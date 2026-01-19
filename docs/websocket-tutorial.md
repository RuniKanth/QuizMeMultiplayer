# WebSockets in QuizMe Multiplayer

## 1. Why WebSockets?

- Full-duplex TCP tunnel that stays open after the HTTP Upgrade handshake.
- Messages flow in both directions with millisecond latency, which is essential for live trivia updates.
- Frames are text (JSON here) or binary, and each frame travels over the same TCP socket until either side closes.

## 2. Handshake and Connection Lifecycle

1. Client performs an HTTP GET upgrade to `/ws`.
2. Node's `WebSocketServer` accepts the request and emits a `connection` event.
3. QuizMe immediately sends the current game snapshot so late joiners see the lobby state.
4. Subsequent communication stays inside the persistent WebSocket channel until the user disconnects.

```mermaid
sequenceDiagram
  participant Client
  participant Server
  Client->>Server: HTTP GET /ws (Upgrade)
  Server-->>Client: 101 Switching Protocols
  Client->>Server: JSON { type: "join", playerName }
  Server->>Server: gameManager.addPlayer()
  Server-->>Client: JSON { type: "player_joined" }
  Server-->>All: JSON { type: "game_state" }
```

## 3. Server-Side Architecture

- `WebSocketServer` is created in [server/routes.ts](server/routes.ts) and bound to the HTTP server to reuse TLS, cookies, and ports.
- Active connections are tracked in two sets: `clients` for all sockets and `adminConnections` for monitoring UIs.
- Player IDs map to sockets via `playerConnections` so the server can target individuals (e.g., kick on reset).
- Helper functions `broadcast`, `broadcastToAdmins`, and `sendToClient` centralize message fan-out to avoid code duplication.

```mermaid
flowchart TD
    subgraph Routing Layer
        A[HTTP Routes]
    end
    subgraph Realtime Layer
        B[WebSocketServer]
        C[clients Set]
        D[playerConnections Map]
        E[adminConnections Set]
    end
    subgraph Game Logic
        F[GameManager]
        G[BackgroundWorker]
        H[globalOrchestrator]
    end
    A -->|Upgrade /ws| B
    B -->|connection| C
    B -->|identify players| D
    B -->|admin_subscribe| E
    C -->|messages| F
    F -->|state change| B
    G -->|question packets| F
    H -->|pre-cached packets| F
```

## 4. Message Contracts

All payloads are defined in [shared/schema.ts](shared/schema.ts), keeping TypeScript types in sync across the monorepo.

### Client ➜ Server (`WSClientMessage`)

| Type              | Payload                              | Purpose                            |
| ----------------- | ------------------------------------ | ---------------------------------- |
| `join`            | `playerName`                         | add a contestant and receive an ID |
| `start_game`      | —                                    | admin/manual start fallback        |
| `submit_answer`   | `playerId`, `questionId`, `answer`   | push real-time answers             |
| `play_again`      | —                                    | reset state for a new round        |
| `player_typing`   | `playerId`, `questionId`, `isTyping` | signal typing presence to admins   |
| `admin_subscribe` | —                                    | register admin socket              |

### Server ➜ Client (`WSServerMessage`)

- `game_state`: canonical state tree for lobby/countdown/quiz/results pages.
- `player_joined`: notifies the new player about the generated ID.
- `game_preparing`, `topics_selected`, `countdown_start`, `quiz_start`: orchestrate the pre-quiz pipeline.
- `answer_result`, `ai_explanation`: instant feedback and fun facts per question.
- `game_end`, `post_game_insights`: final scoring plus AI-generated recap.
- `player_typing_update`, `player_answer_update`, `admin_game_monitor`: admin-only telemetry.
- `error`: surfaced whenever guard clauses fail, e.g., during question generation.

## 5. Core Event Handlers in `registerRoutes`

- `connection`: adds the socket to `clients`, ships the latest state, and wires listeners for `message`, `close`, and `error`.
- `message`: parses JSON and routes to gameplay logic using a `switch` statement; each branch touches GameManager and broadcasts results.
- `close`: removes the socket from the tracking sets, recalculates minimum players, and may reset the game.
- `error`: cleans up the socket so stale connections do not linger.

## 6. Game Start Flow

1. `start_game` (manual) or auto trigger runs `startGameFlow`.
2. Guard clauses prevent concurrent starts and ensure sufficient players.
3. Questions are sourced from the orchestrator cache, screen-scraper cache, or fallback generators.
4. GameManager transitions to countdown, quiz, and ultimately results while the WebSocket layer broadcasts each phase.

```mermaid
sequenceDiagram
  participant Player
  participant Server
  participant GameManager
  participant Orchestrator
  Player->>Server: { type: "start_game" }
  Server->>GameManager: canStartGame?
  GameManager-->>Server: true
  Server->>Orchestrator: getReadyPacket()
  Orchestrator-->>Server: { questions, topics }
  Server->>GameManager: startGame()
  GameManager-->>Server: state(countdown)
  Server-->>All: { type: "game_state" }
  Server-->>All: { type: "quiz_start" }
  GameManager-->>Server: quiz timer
  GameManager-->>Server: endQuiz()
  Server-->>All: { type: "game_end" }
```

## 7. Error Handling

- Any caught exception in `startGameFlow` emits `{ type: "error", message: "Failed to generate questions. Please try again." }`.
- `submit_answer` failures similarly notify the player and keep the socket alive.
- Admin reset forcibly closes player sockets so next rounds start from a clean slate.

## 8. Extending the Channel Safely

- Keep new message types co-located in [shared/schema.ts](shared/schema.ts) to enforce type checking between client and server.
- Wrap any broadcast fan-out in try/catch and prefer idempotent messages so late clients can resync via `game_state`.
- When adding background jobs, ensure they push updates through WebSockets rather than polling.
