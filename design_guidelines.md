# QuizMe - Design Guidelines

## Design Approach

**Selected Approach:** Reference-Based with System Foundation
- **Primary References:** Kahoot (engaging quiz gameplay), Linear (clean modern UI), Discord (multiplayer lobby experience)
- **Supporting System:** Material Design principles for interactive feedback and component structure
- **Justification:** Quiz games require immediate visual clarity, real-time engagement, and multi-state interfaces. Drawing from proven quiz platforms while maintaining modern aesthetics ensures both functionality and appeal.

## Core Design Principles

1. **State-Driven Clarity:** Each game phase (lobby, topic reveal, countdown, quiz, results) has distinct visual hierarchy
2. **Real-Time Transparency:** All player actions and scores visible immediately without lag perception
3. **Focused Interaction:** Minimal distractions during gameplay; bold, clear calls-to-action
4. **Competitive Energy:** Visual design supports excitement without overwhelming functionality

## Typography System

**Font Stack:** 
- Primary: Inter (via Google Fonts) - Clean, modern, excellent readability
- Display: Space Grotesk (via Google Fonts) - Bold headings and game states

**Hierarchy:**
- Game State Headers: Space Grotesk, text-5xl to text-6xl, font-bold (e.g., "WINNER!", "Get Ready!")
- Topic Announcements: Space Grotesk, text-3xl to text-4xl, font-semibold
- Questions: Inter, text-xl to text-2xl, font-medium, leading-relaxed for readability
- Player Names: Inter, text-base to text-lg, font-semibold
- Scores/Timers: Inter, text-2xl to text-4xl, font-bold, tabular-nums
- Body/Instructions: Inter, text-sm to text-base, font-normal
- Button Text: Inter, text-base, font-semibold, uppercase tracking

## Layout System

**Spacing Primitives:** Tailwind units of 2, 4, 6, and 8
- Micro spacing (gaps, padding within components): 2, 4
- Component spacing (between elements): 4, 6
- Section spacing (major layout divisions): 6, 8
- Generous whitespace around critical actions (submit buttons): 8

**Grid Structure:**
- Container: max-w-6xl mx-auto px-4
- Lobby grid: grid-cols-1 md:grid-cols-2 gap-6 for player cards
- Question layout: Single column max-w-3xl for focus
- Scoreboard: Compact vertical list, fixed position top-right

## Component Library

### Lobby Phase
**Player Entry Card:**
- Centered card (max-w-md mx-auto)
- Large text input (h-14, text-xl, rounded-lg)
- Prominent "Join Game" button (w-full, h-12, rounded-lg, font-semibold)
- Player count indicator (text-sm, subtle)

**Active Players Display:**
- Grid of player cards (2x2 on desktop, stacked on mobile)
- Each card: p-6, rounded-xl, border-2
- Player name: text-xl, font-semibold
- "Waiting..." status indicator
- Maximum capacity message: Full-screen modal overlay with prominent message

### Topic Reveal Phase
**Topic Announcement:**
- Full-screen takeover experience
- Large heading: "I have selected the following topics today"
- Topics displayed as large pills/badges
- Grid: grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4
- Each topic: px-6 py-4, rounded-full, text-lg, font-medium, border-2
- Auto-transition after 5 seconds

### Countdown Phase
**Countdown Display:**
- Full-screen centered experience
- "Starting the game in..." text-2xl
- Massive countdown number: text-9xl, font-bold, Space Grotesk
- Pulsing animation on countdown (scale subtly)
- Progress ring visualization around number (optional enhancement)

### Quiz Phase
**Game Interface Layout:**
- Scoreboard (fixed top-right): 
  - Compact card, p-4, rounded-lg
  - Player list with live scores
  - Each player: flex justify-between, py-2
  - Name (font-semibold) + Score (text-xl, tabular-nums)

- Timer (fixed top-center or top-left):
  - Large display: text-4xl, font-bold
  - Format: "1:30" with seconds countdown
  - Visual urgency as time runs low (last 20 seconds)

- Question Container (main content area):
  - max-w-3xl mx-auto
  - Vertical stack of 5 questions
  - Each question card: mb-6, p-6, rounded-xl, border
  - Question number badge: Small pill, top-left
  - Question text: text-xl, font-medium, mb-4
  - Answer input: w-full, h-12, text-lg, rounded-lg, border-2
  - Submit button: ml-auto, px-8, py-3, rounded-lg
  - Submitted state: Disabled input, subtle checkmark or lock icon

**Answer Feedback:**
- Correct: Subtle success border on input (border-2)
- Incorrect: Subtle error border on input (border-2)
- Submitted: Input disabled with reduced opacity

### Results Phase
**Winner Display:**
- Full-screen celebration
- "WINNER!" heading: text-6xl, font-bold, Space Grotesk
- Winner name(s): text-4xl, font-semibold
- Final scores table: Ranked list, max-w-md mx-auto
- Each player row: flex justify-between, py-4, border-b
- Top 3 with visual distinction (larger text, subtle emphasis)
- "Play Again" button: Prominent CTA, centered below results

## Interactive Elements

**Buttons:**
- Primary (Join, Submit): px-8, py-3, rounded-lg, font-semibold, uppercase tracking, shadow-md
- Secondary (Play Again): px-6, py-2.5, rounded-lg, font-medium
- Disabled state: opacity-50, cursor-not-allowed

**Input Fields:**
- Text inputs: h-12 to h-14, px-4, rounded-lg, border-2, focus:ring-2, focus:ring-offset-2
- Placeholder text: opacity-50
- Focus state: Clear ring indicator without visual jump

**Cards:**
- Player cards: p-6, rounded-xl, border-2, shadow-sm
- Question cards: p-6, rounded-xl, border, transition-shadow (subtle hover)
- Scoreboard: p-4, rounded-lg, backdrop-blur-sm (if overlaying)

**Icons:**
- Library: Heroicons (outline for UI, solid for states)
- Usage: Checkmarks for submitted, timer icon, trophy for winners
- Size: w-5 h-5 for inline, w-8 h-8 for feature icons

## Animations

**Minimal, Purposeful Motion:**
- Countdown: Gentle scale pulse (0.95 to 1.05) every second
- Score updates: Quick number increment animation (100-200ms)
- Question submission: Fade-out submit button, fade-in checkmark
- Winner reveal: Staggered fade-in for names (200ms delay)
- State transitions: 300ms fade between game phases

**Avoid:** Confetti, excessive particle effects, distracting background animations

## Responsive Behavior

**Mobile (< 768px):**
- Single column layouts throughout
- Scoreboard: Fixed top banner (horizontal scroll if needed) or collapsible drawer
- Questions: Full-width cards, stacked vertically
- Reduced font sizes: Maintain hierarchy ratios
- Touch-friendly targets: Minimum h-12 for all interactive elements

**Tablet (768px - 1024px):**
- Two-column player grid in lobby
- Scoreboard: Fixed top-right, slightly smaller
- Questions: max-w-2xl

**Desktop (> 1024px):**
- Full layout as described
- Scoreboard: Fixed top-right with generous padding
- Questions: max-w-3xl for optimal readability

## Accessibility

- High contrast text throughout
- Focus indicators on all interactive elements (ring-2, ring-offset-2)
- Semantic HTML: <button> for actions, <input> for text entry
- ARIA labels for timer, score updates
- Keyboard navigation: Tab through questions, Enter to submit
- Screen reader announcements for score changes, game state transitions

## Images

This application does not require hero images or decorative imagery. The focus is purely on functional UI components, real-time data display, and game state visualization. Any visual interest comes from typography, layout, and subtle interactive feedback rather than imagery.