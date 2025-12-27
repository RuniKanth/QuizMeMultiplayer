# QuizMe - Real-time Multiplayer Quiz Game

## Overview

QuizMe is a real-time multiplayer quiz game that dynamically generates AI-powered questions based on current news and selected topics. It supports 2-4 players through distinct game phases: lobby, topic reveal, countdown, quiz rounds, and results. The application leverages WebSocket connections for real-time synchronization, AI services (OpenAI and Perplexity) for question generation, and a modern React frontend with TypeScript. Its core ambition is to provide engaging, up-to-date quiz content with a seamless multiplayer experience.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### UI/UX Decisions

The frontend is built with React and TypeScript, utilizing Vite for fast development. It employs `shadcn/ui` based on Radix UI primitives and Tailwind CSS, adhering to Material Design principles with inspirations from Kahoot, Linear, and Discord. Typography uses Inter and Space Grotesk. The UI supports distinct game phases: Lobby, TopicReveal, Countdown, Quiz, and Results, each with tailored components and animations.

### Technical Implementations

**Frontend:**
- **Framework:** React with TypeScript.
- **Routing:** Wouter for client-side routing.
- **State Management:** React hooks for local state, TanStack Query for API data (though WebSockets are primary).
- **Styling:** Tailwind CSS with custom design tokens.

**Backend:**
- **Server:** Express.js on Node.js.
- **Real-time Communication:** `ws` library for WebSocket connections, using a JSON-based message protocol.
- **Game State Management:** In-memory `GameManager` class handles ephemeral game state; no persistent database currently. Correct answers are stored server-side only until the results phase to prevent cheating.
- **Multi-Agent Question Factory:** Uses multiple AI models (OpenAI, Gemini) in parallel for question generation. It pre-caches multiple question packets to ensure instant game starts and uses a unified AI client for model agnosticism. Features automatic failover if one AI model fails.
- **Multi-Provider Trivia System:** Integrates OpenTriviaDB, The Trivia API, and jService for diverse questions. Includes smart deduplication and a weighted distribution strategy.

**AI Integration:**
- **Question Generation Pipeline:** Background workers continuously generate questions using Perplexity for news search (`sonar` model, `search_recency_filter: "week"`) and OpenAI (GPT-5) for natural language question creation.
- **Question Quality:** AI prompts enforce canonical names, mutually exclusive choices, and single definitive answers. Server-side validation filters overlapping incorrect answers.
- **Current Events Agentic Feature:** Intelligently scrapes news from sources like news.google.com, espn.com, and msn.com/entertainment to generate fresh, relevant questions. Tracks used questions to prevent repetition.

### Feature Specifications

- **Configurable Question Count:** Admin can set 5-15 questions per game, with 75% multiple choice and 25% text-based.
- **Admin Console:** A dedicated `/admin` route allows configuration of player settings (min/max players), game modes (General Knowledge, Screen Scrape), and real-time broadcasting of settings.
- **Website Scrape Validation:** Live URL validation checks if a website allows screen scraping before a "Screen Scrape" game starts, providing visual feedback.
- **Question History:** A shared `QuestionHistoryStore` singleton prevents question repetition across games and generation paths.
- **Loading States:** "We are getting things ready..." message with spinner for improved user experience during game setup.
- **Comprehensive Results:** Displays all questions, correct answers, and player performance with correct/incorrect indicators and a sorted scoreboard.
- **"Play Again" Functionality:** Allows quick game restarts, leveraging pre-cached question packets for near-instant new games.

## External Dependencies

### Third-Party Services

-   **OpenAI API:** For advanced natural language question generation (GPT-5).
-   **Perplexity API:** For real-time news search and summarization.
-   **OpenTriviaDB, The Trivia API, jService (Jeopardy):** External trivia question sources.

### Key npm Packages

**Frontend:**
-   `@tanstack/react-query`: Server state management.
-   `@radix-ui/*`: Accessible UI primitives.
-   `wouter`: Lightweight client-side routing.
-   `tailwindcss`: CSS framework.

**Backend:**
-   `express`: Web server framework.
-   `ws`: WebSocket server.
-   `drizzle-orm`, `@neondatabase/serverless`: Configured for future PostgreSQL integration.
-   `openai`: OpenAI API client.
-   `zod`: Schema validation.

### Environment Variables

-   `OPENAI_API_KEY`
-   `PERPLEXITY_API_KEY`
-   `DATABASE_URL` (optional for current functionality)

### Design Assets

-   **Fonts:** Inter and Space Grotesk (Google Fonts).
-   **Icons:** Lucide React.