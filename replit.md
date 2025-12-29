# QuizMe Pro - Real-time Multiplayer Trivia Game

## Overview

QuizMe Pro is a real-time multiplayer trivia game designed for corporate team building. It supports 2-4 players competing through synchronized game phases with AI-powered question generation and verified trivia from multiple APIs. The application prioritizes reliability with graceful fallbacks and anti-hallucination safeguards.

**Core Value Proposition:** Engaging, up-to-date quiz content with seamless multiplayer experience and fair partial credit scoring.

---

## Game Modes

### 1. General Knowledge Mode
- **Composition:** 20% Current Events (from last 30 days) + 80% Trivia from verified APIs
- **Question Format:** 75% Multiple Choice, 25% Text-based
- **Question Count:** Configurable 5-15 questions per game

### 2. Company IQ Mode (Planned)
- Custom questions for company-specific knowledge
- Not yet fully implemented

---

## AI Architecture

### Primary AI Pipeline (Current Events - 20% of questions)

**Retrieval-Augmented Generation (RAG) Approach:**
1. **Perplexity + Gemini** (Primary) - Perplexity fetches REAL news, Gemini creates questions from verified headlines
2. **Web Scraping + Gemini** (Fallback) - Scrape real news sites, Gemini processes headlines
3. **Trivia APIs only** (Final fallback) - Game continues with 100% trivia if grounded sources fail

**Gemini Model Chain:**
- gemini-3-pro-preview → gemini-2.5-pro → gemini-2.0-flash (unlimited RPD)

**Key Files:**
- `server/current-events-service.ts` - Perplexity retrieval + Gemini question generation
- `server/multi-model-client.ts` - Multi-model client abstraction

**Anti-Hallucination Safeguards:**
- **Grounded generation**: Perplexity fetches real headlines FIRST, then Gemini creates questions from those verified facts
- Temperature set to **0.1** for question generation (very low - just reformatting facts)
- Questions can ONLY be about events in the retrieved headlines - no invention allowed
- If grounded sources fail, game uses trivia-only (better than fake "current events")
- Category distribution: World News, Sports, Entertainment, Technology, Politics

### Answer Evaluation AI

**Model:** OpenAI GPT-4o-mini (fast, cost-effective)
**File:** `server/ai-game-master.ts`

**Partial Credit System (Three-Tier Logic):**
1. **Fast Local Checks (No AI cost):**
   - Exact match → Correct
   - Levenshtein similarity ≥90% → Correct (handles typos like "Mumtaz" vs "Mumtaj")
   - Levenshtein similarity 70-89% → Partial credit
   - Partial name match → Partial credit (e.g., "Thomas" for "Thomas Edison")
   - Substring match → Partial credit (player answer contained in correct answer)

2. **AI Evaluation (Only if local checks fail):**
   - GPT-4o-mini evaluates semantic equivalence
   - Generous with synonyms, abbreviations, alternate names

### Perplexity API Usage

- **Perplexity API:** NOW ACTIVELY USED for current events grounding. Fetches real news headlines which are then passed to Gemini for question generation. This prevents hallucination of fake events.

---

## Trivia API Integration

### Multi-Provider System (80% of General Knowledge questions)

**Providers:**
1. **OpenTriviaDB** - Primary source, multiple categories
2. **The Trivia API** - Secondary source, good variety
3. **jService** - Jeopardy-style clues for text questions

**Key Features:**
- Parallel fetching from 3 categories per provider for topic diversity
- Smart deduplication using question hashing (`server/question-history.ts`)
- Weighted distribution across providers
- HTML entity decoding for clean question text

**Category Mapping:**
- Sports, Entertainment, Lifestyle, History, Geography, Civics, Technology, Business

---

## Real-time Architecture

### WebSocket Communication
- **Library:** `ws` (raw WebSocket, not Socket.io)
- **Protocol:** JSON-based message types
- **File:** `server/routes.ts` (WebSocket handler)

### Game State Management
- **In-memory storage** via `GameManager` class
- **No database persistence** for game state (ephemeral by design)
- **Cheating prevention:** Correct answers stored server-side only until results phase

### Game Phases
1. **Lobby** - Players join, admin configures game
2. **TopicReveal** - Show selected topics
3. **Countdown** - 3-2-1 before questions
4. **Quiz** - Questions displayed one at a time, real-time scoring
5. **Results** - Final scoreboard with question review

---

## Frontend Architecture

### Stack
- **Framework:** React 18 with TypeScript
- **Build Tool:** Vite
- **Routing:** Wouter (lightweight client-side routing)
- **State:** React hooks + TanStack Query v5 (primarily WebSockets for real-time)
- **Styling:** Tailwind CSS + shadcn/ui (Radix UI primitives)

### Key Components
- `client/src/pages/Home.tsx` - Main game interface
- `client/src/components/Quiz.tsx` - Question display and answering
- `client/src/components/Lobby.tsx` - Pre-game player gathering
- `client/src/components/Results.tsx` - End-game scoreboard

### Design System
- **Fonts:** Inter (body), Space Grotesk (headings)
- **Icons:** Lucide React
- **Inspiration:** Kahoot, Linear, Discord
- **Dark/Light Mode:** Theme provider with localStorage sync

---

## Backend Architecture

### Stack
- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** PostgreSQL (Neon) via Drizzle ORM (configured but minimal usage)
- **Validation:** Zod schemas

### Key Files
- `server/routes.ts` - HTTP and WebSocket endpoints
- `server/game-manager.ts` - Game state orchestration
- `server/question-orchestrator.ts` - Coordinates question generation
- `server/current-events-service.ts` - Gemini-powered current events
- `server/trivia-providers.ts` - Multi-API trivia fetching
- `server/ai-game-master.ts` - Answer evaluation with partial credit

---

## Major Design Decisions

### 1. AI Model Selection
**Decision:** Use Gemini over Perplexity for current events
**Rationale:** Gemini models have built-in knowledge of recent events without requiring web search API calls. User has unlimited RPD on gemini-2.0-flash.

### 2. Anti-Hallucination Strategy
**Decision:** Temperature 0.2 + explicit prompt constraints
**Rationale:** Low temperature reduces creative fabrication. Prompts explicitly forbid creating questions about future events as if they happened.

### 3. Partial Credit System
**Decision:** Three-tier evaluation (local → local → AI)
**Rationale:** Fast local checks handle 90%+ of cases without AI costs. "Thomas" for "Thomas Edison" now correctly gives partial credit via substring/word matching.

### 4. Graceful Degradation
**Decision:** Game works with trivia-only if AI quotas exceeded
**Rationale:** Corporate events cannot fail. If Gemini is unavailable, game continues with 100% trivia API questions.

### 5. Desktop Logo Positioning
**Decision:** Use `sticky` instead of `fixed` positioning
**Rationale:** `fixed` positioning doesn't work correctly inside `overflow-auto` scroll containers. Sticky respects the scroll container.

### 6. Question Diversity
**Decision:** Fetch from 3 categories in parallel per trivia provider
**Rationale:** Ensures topic variety even when specific topics map to the same category ID.

---

## Environment Variables

### Required
- `OPENAI_API_KEY` - For answer evaluation (GPT-4o-mini)
- `GEMINI_API_KEY` - For current events generation

### Optional
- `DATABASE_URL` - PostgreSQL connection (Neon)
- `PERPLEXITY_API_KEY` - Configured but not actively used
- `SESSION_SECRET` - For session management

---

## Key npm Packages

### Frontend
- `@tanstack/react-query` - Server state management
- `@radix-ui/*` - Accessible UI primitives
- `wouter` - Client-side routing
- `tailwindcss` - CSS framework
- `framer-motion` - Animations

### Backend
- `express` - Web server
- `ws` - WebSocket server
- `drizzle-orm` - Database ORM
- `@google/genai` - Gemini AI SDK
- `openai` - OpenAI API client
- `zod` - Schema validation
- `uuid` - Unique ID generation

---

## File Structure

```
├── client/
│   ├── src/
│   │   ├── components/     # React components
│   │   ├── pages/          # Route pages
│   │   ├── hooks/          # Custom hooks
│   │   └── lib/            # Utilities
├── server/
│   ├── routes.ts           # API + WebSocket endpoints
│   ├── game-manager.ts     # Game state management
│   ├── current-events-service.ts  # Gemini integration
│   ├── trivia-providers.ts # Multi-API trivia
│   ├── ai-game-master.ts   # Answer evaluation
│   ├── question-orchestrator.ts   # Question coordination
│   └── question-history.ts # Deduplication
├── shared/
│   └── schema.ts           # Drizzle schema + types
└── replit.md               # This documentation
```

---

## User Preferences

- **Communication Style:** Simple, everyday language
- **Technical Approach:** Prioritize reliability over features
- **Cost Awareness:** User monitors AI API costs closely

---

## Known Limitations

1. Company IQ mode not fully implemented
2. Minimum 2 players required to start
3. No persistent game history (games are ephemeral)

---

## Future Considerations

1. Single-player mode (planned for remix/branch)
2. Company IQ custom question upload
3. Persistent leaderboards
4. Tournament mode

---

*Last Updated: December 2024*
