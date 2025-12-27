# QuizMe - Real-time Multiplayer Quiz Game

## Overview

QuizMe is a real-time multiplayer quiz game that generates AI-powered questions based on current news and selected topics. The game supports 2-4 players competing simultaneously through multiple game phases: lobby, topic reveal, countdown, quiz rounds, and results.

The application uses WebSocket connections for real-time gameplay synchronization, AI services (OpenAI and Perplexity) for dynamic question generation from recent news, and a modern React frontend with TypeScript for type safety.

## User Preferences

Preferred communication style: Simple, everyday language.

## Recent Changes (December 27, 2025)

### Shared Question History Fix
- **Unified Deduplication**: Orchestrator and BackgroundWorker now share the same QuestionHistoryStore singleton
- **Immediate Tracking**: Current Events questions marked as used immediately during generation
- **No More Repeats**: Questions are tracked across all generation paths (orchestrator, background worker, trivia providers)
- **Play Again Sync**: All players properly reset state when quiz_start is received

### Multi-Agent Question Factory (Major Update)
- **Multiple AI Models**: Gemini and OpenAI working in parallel for question generation
- **Pre-cached Packets**: 3 question packets (45+ questions) ready in buffer at all times
- **Instant "Play Again"**: Uses pre-cached packets for <250ms game start
- **Unified AI Client**: Single function that works with any model (no code duplication)
- **Concurrent Agents**: While Game 1 plays, background agents prepare Games 2 and 3
- **Automatic Failover**: If one model fails, system uses the other

### Key Files
- `server/multi-model-client.ts` - Unified AI client supporting OpenAI and Gemini
- `server/question-orchestrator.ts` - Concurrent background question generation with buffer management
- `server/trivia-providers.ts` - Exports shared singleton instances: `sharedQuestionHistory`, `sharedQuestionMixer`

## Previous Changes (December 25, 2025)

### Multi-Provider Trivia System
- **Three Trivia Sources**: Questions now pulled from OpenTriviaDB, The Trivia API, and jService (Jeopardy)
- **Question History Tracking**: Rolling 50-game window prevents repeats for 10+ games
- **Smart Deduplication**: Hash-based tracking of up to 500 questions
- **Fresh Questions Per Game**: Each game generates new questions instead of reusing cached packets
- **Weighted Distribution**: 40% OpenTDB, 35% The Trivia API, 25% jService
- **Fallback System**: If not enough unique questions, backfills with least-recently-used ones

### New Files
- `server/trivia-providers.ts` - Multi-provider question fetching with QuestionMixer and QuestionHistoryStore

### Loading State Improvements
- **"We are getting things ready..."** message with spinner shown when:
  - Players join quickly after admin saves settings (in Lobby)
  - "Play Again" button is clicked (on Results screen)
- **WebSocket Message**: New `game_preparing` message type notifies clients

## Previous Changes (December 22, 2025)

### Question Repetition Fix (Superseded by Multi-Provider System)
- **Increased Page Crawling**: Now scrapes up to 8 additional pages (was 4) plus 6 fallback paths
- **Question Deduplication**: Tracks up to 500 used questions across games to prevent repetition
- **Smart Backfill**: If not enough unique questions, backfills with least-recently-used ones
- **Improved Prompts**: 2 random question styles per generation for more variety, increased max_tokens to 2500

### Admin Reset Game Feature
- **Reset Button**: Red "Reset Game & Disconnect All Players" button in admin console
- **Player Disconnection**: Closes all player WebSocket connections with a notification
- **Auth Protected**: Requires admin token in Authorization header
- **REST API Endpoint**: `POST /api/admin/reset` - Disconnect all players and reset to lobby

### Company IQ URL Validation Feature
- **Live URL Check**: When entering a website URL in Company IQ mode, the system automatically validates if the site allows screen scraping
- **Visual Indicators**: 
  - Loading spinner while checking
  - Green checkmark with "Website allows screen scrape requests" if accessible
  - Red X with specific error message if blocked (403, 401, 404, timeout, etc.)
- **Debounced Check**: Validates 500ms after user stops typing to avoid excessive requests
- **REST API Endpoint**: `POST /api/admin/scrape-check` - Test website accessibility before game starts

### Previous Changes (December 16, 2025)

### Configurable Question Count Feature
- **Admin Console UI**: Added "Number of Questions" input (5-15) in Player Settings card
- **75% Multiple Choice Ratio**: Questions split as 75% multiple choice, 25% text-based
- **Persistence**: Question count saves and syncs with all connected players via WebSocket
- **Default**: 5 questions per game

### Current Events Agentic Feature
- **Renamed "Current News" to "Current Events"** - Parent category with intelligent subtopics
- **Agentic Subtopics** - Automatically scrapes news from:
  - **Current News** → news.google.com
  - **Current Sports** → espn.com
  - **Current Entertainment** → msn.com/entertainment
- **Smart Question Generation** - Uses same AI pipeline as Screen Scrape mode for accurate, fresh questions
- **Question Deduplication** - Tracks used questions (up to 500) to prevent repetition across game sessions
- **Hybrid Topic Handling** - Current Events uses agentic scraping, other categories use OpenTriviaDB

### New Files
- `server/current-events-service.ts` - Agentic news scraping with subtopic selection and deduplication

### Previous Changes (December 13, 2025)

### Admin Console Feature
- **Admin Console UI**: New `/admin` route with full game configuration interface
- **Player Settings**: Configurable min (1-10) and max (1-20) players
- **Game Modes**:
  - **General Knowledge**: Uses OpenTriviaDB + agentic Current Events scraping
  - **Screen Scrape**: Enter any website URL, AI generates 5 questions from content
- **Real-time Settings Broadcast**: Admin changes instantly update all connected players via WebSocket
- **REST API Endpoints**:
  - `GET /api/admin/settings` - Retrieve current settings
  - `PUT /api/admin/settings` - Update settings with validation
  - `GET /api/admin/status` - Get current game phase and player count

### Other Files
- `server/scrape-service.ts` - Website fetching, parsing, and OpenAI question generation
- `client/src/pages/Admin.tsx` - Admin console UI with forms

### Previous Changes (November 3, 2025)
- **Empty Correct Answers Fix**: Modified `GameManager.getState()` to return questions with correct answers when phase is "results"
- **Topic Display Fix**: Fixed game flow to properly show selected topics with countdown timer
- **Enhanced AI Prompts**: Natural-sounding questions instead of copy-pasted news
- **Comprehensive Results**: All questions with correct answers and performance indicators

## System Architecture

### Frontend Architecture

**Framework & Build System**
- **React with TypeScript**: Component-based UI using functional components and hooks
- **Vite**: Fast development server and optimized production builds
- **Wouter**: Lightweight client-side routing (currently single-page application)

**UI Component System**
- **shadcn/ui**: Radix UI primitives with Tailwind CSS styling
- **Design System**: Material Design principles with influences from Kahoot, Linear, and Discord
- **Typography**: Inter (primary) and Space Grotesk (display headings) via Google Fonts
- **Styling**: Tailwind CSS with custom design tokens for colors, spacing, and elevation states

**State Management**
- **Local Component State**: React hooks (useState, useEffect, useRef) for UI state
- **WebSocket Connection**: Single persistent connection managed in Home component
- **TanStack Query**: Configured for API data fetching (though WebSocket is primary communication)

**Game Phases UI Components**
1. **Lobby**: Player entry, waiting room with 2-4 player support
2. **TopicReveal**: Animated display of AI-selected quiz topics
3. **Countdown**: 5-second visual countdown before quiz starts
4. **Quiz**: Question display with input fields, timer (90 seconds), answer submission tracking
5. **Results**: Winner announcement, final scoreboard with rankings

### Backend Architecture

**Server Framework**
- **Express.js**: HTTP server with middleware for JSON parsing and logging
- **Node.js**: Runtime environment with ES modules

**Real-time Communication**
- **WebSocket Server**: ws library for bidirectional real-time communication
- **Message Protocol**: JSON-based client/server message types defined in shared schema
- **Connection Management**: Broadcast and unicast messaging to connected clients

**Game State Management**
- **In-Memory State**: GameManager class maintains ephemeral game state
- **No Persistent Storage**: Game sessions are temporary; no database needed
- **State Security**: Correct answers stripped from client-facing game state to prevent cheating

**Game Logic (GameManager)**
- Player management (join, leave, score tracking)
- Game phase transitions (lobby → topic reveal → countdown → quiz → results)
- Topic selection from predefined bank
- Question generation coordination with AI services
- Answer validation and scoring (case-insensitive)
- Winner determination (including tie handling)

**Results Display Features**
- **Question Review**: All 5 questions displayed with correct answers at end of game
- **Player Performance Tracking**: Each player's answers marked with:
  - ✅ Green checkmark for correct answers
  - ❌ Red X for incorrect or unanswered questions
  - Incorrect answers shown in parentheses
- **Final Scoreboard**: Sorted rankings with trophy icons for top 3 positions
- **Play Again**: Quick restart preserving current players

### AI Integration

**Question Generation Pipeline**
1. **Background Pre-Generation**: Background worker continuously generates 10 topic combinations using Perplexity + OpenAI
2. **News Search**: Perplexity API (`sonar` model) fetches recent news from past week using `search_recency_filter: "week"`
3. **Question Generation**: OpenAI API (`gpt-5` model) creates well-formed, natural-sounding trivia questions from news
   - Questions formatted as proper questions, not copy-pasted news statements
   - Single-word answers enforced (person's last name, company name, country, number, etc.)
4. **Topic Selection**: Game selects from available AI-cached topics (reversed flow to guarantee news-based questions)
5. **Security**: Correct answers stored server-side only; never sent to clients until results phase

**External AI Services**
- **Perplexity API**: Web search with recency filters for up-to-date news content
- **OpenAI API**: GPT-5 for natural language question generation from news summaries

### Database Schema

**Current State**: No database implementation
- Game state is ephemeral and stored in-memory
- Sessions reset when server restarts
- Drizzle ORM configured but not actively used (schema file exists, PostgreSQL dialect configured)

**Drizzle Configuration Present**
- Schema location: `shared/schema.ts`
- Migration output: `./migrations`
- Database URL environment variable expected but not required for current functionality
- Neon serverless PostgreSQL driver included in dependencies

**Note**: The application may be extended to use PostgreSQL with Drizzle ORM for persistent features (leaderboards, user accounts, game history) in future iterations.

### Shared Type Definitions

**Schema Location**: `shared/schema.ts`

**Core Types**
- `GamePhase`: Union type for game states
- `Player`: Player data with ID, name, score, and answers
- `Question`: Question data with ID, question text, and correct answer
- `GameState`: Complete game state including phase, players, topics, questions, and timestamps
- `WSClientMessage`: Client→Server WebSocket message types (join, start_game, submit_answer)
- `WSServerMessage`: Server→Client WebSocket message types (game_state, player_joined, answer_result, etc.)

**Validation**: Zod schemas for runtime type validation of player data and answer submissions

## External Dependencies

### Third-Party Services

**AI Services**
- **OpenAI API**: Question generation using GPT-5 model (requires `OPENAI_API_KEY`)
- **Perplexity API**: News search and summarization (requires `PERPLEXITY_API_KEY`)

### Key npm Packages

**Frontend**
- `@tanstack/react-query`: Server state management and caching
- `@radix-ui/*`: Accessible UI component primitives (20+ components)
- `wouter`: Lightweight routing
- `class-variance-authority`: Component variant styling
- `tailwindcss`: Utility-first CSS framework
- `date-fns`: Date manipulation utilities

**Backend**
- `express`: Web server framework
- `ws`: WebSocket server implementation
- `drizzle-orm`: TypeScript ORM (configured for future use)
- `@neondatabase/serverless`: PostgreSQL driver (configured for future use)
- `openai`: Official OpenAI API client
- `zod`: Schema validation

**Development**
- `vite`: Build tool and dev server
- `typescript`: Static type checking
- `@replit/vite-plugin-*`: Replit-specific development tooling
- `tsx`: TypeScript execution for Node.js

### Environment Variables Required

- `OPENAI_API_KEY`: OpenAI API authentication
- `PERPLEXITY_API_KEY`: Perplexity API authentication
- `DATABASE_URL`: PostgreSQL connection string (configured but not required for current functionality)
- `NODE_ENV`: Environment mode (development/production)

### Design Assets

**Fonts**: Google Fonts CDN
- Inter: 400, 500, 600, 700 weights
- Space Grotesk: 600, 700 weights

**Icons**: Lucide React icon library