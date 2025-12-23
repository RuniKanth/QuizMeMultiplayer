import { z } from "zod";

// Game State Types
export type GamePhase = 
  | "lobby" 
  | "topic_reveal" 
  | "countdown" 
  | "quiz" 
  | "results";

// Game Mode Types
export type GameMode = "general_knowledge" | "screen_scrape";

// Admin Settings Schema
export const adminSettingsSchema = z.object({
  gameMode: z.enum(["general_knowledge", "screen_scrape"]).default("general_knowledge"),
  minPlayers: z.number().min(1).max(10).default(2),
  maxPlayers: z.number().min(1).max(20).default(2),
  questionCount: z.number().min(5).max(15).default(5),
  scrapeUrl: z.string().url().optional(),
  scrapeCompanyName: z.string().optional(),
});

export type AdminSettings = z.infer<typeof adminSettingsSchema>;

export const updateAdminSettingsSchema = adminSettingsSchema.partial();

// Topic Bank
export const TOPIC_BANK = [
  "Current Events",
  "Sports",
  "Entertainment",
  "Lifestyle",
  "History",
  "Geography",
  "Civics",
  "Technology",
  "Business",
  "Stock Market"
] as const;

// Current Events Subtopics with source URLs
export const CURRENT_EVENTS_SUBTOPICS = {
  "Current News": "https://news.google.com",
  "Current Politics": "https://www.msnbc.com",
  "Current Tech": "https://www.ms.now/",
  "Current Sports": "https://www.espn.com",
  "Current Entertainment": "https://variety.com",
} as const;

export type CurrentEventsSubtopic = keyof typeof CURRENT_EVENTS_SUBTOPICS;

// Player Schema
export const playerSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(50),
  score: z.number().default(0),
  answers: z.record(z.string(), z.string()).default({}), // questionId -> playerAnswer
});

export type Player = z.infer<typeof playerSchema>;

export const insertPlayerSchema = playerSchema.omit({ id: true, score: true, answers: true });
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;

// Question Type for multiple choice vs text input
export type QuestionType = "multiple_choice" | "text";

// Question Schema (enhanced with AI features)
export const questionSchema = z.object({
  id: z.string(),
  question: z.string(),
  correctAnswer: z.string(),
  fullAnswer: z.string().optional(), // Full answer for AI to reference (e.g., "Central Processing Unit" vs "Central")
  explanation: z.string().optional(), // AI-generated fun fact/explanation
  type: z.enum(["multiple_choice", "text"]).default("text"), // Question type: multiple choice or text input
  choices: z.array(z.string()).optional(), // Array of choices for multiple choice questions (includes correct answer)
});

export type Question = z.infer<typeof questionSchema>;

// Answer Submission Schema
export const answerSubmissionSchema = z.object({
  playerId: z.string(),
  questionId: z.string(),
  answer: z.string(),
});

export type AnswerSubmission = z.infer<typeof answerSubmissionSchema>;

// Game State Schema
export const gameStateSchema = z.object({
  phase: z.enum(["lobby", "topic_reveal", "countdown", "quiz", "results"]),
  players: z.array(playerSchema),
  selectedTopics: z.array(z.string()).default([]),
  questions: z.array(questionSchema).default([]),
  quizStartTime: z.number().nullable().default(null),
  countdownStartTime: z.number().nullable().default(null),
  adminSettings: adminSettingsSchema.optional(),
});

export type GameState = z.infer<typeof gameStateSchema>;

// WebSocket Message Types
export type WSClientMessage = 
  | { type: "join"; playerName: string }
  | { type: "submit_answer"; playerId: string; questionId: string; answer: string }
  | { type: "start_game" }
  | { type: "play_again" }
  | { type: "player_typing"; playerId: string; questionId: string; isTyping: boolean }
  | { type: "admin_subscribe" }; // Admin console subscribes to live updates

// Player typing status for admin monitor
export interface PlayerTypingStatus {
  playerId: string;
  playerName: string;
  questionId: string;
  isTyping: boolean;
}

// Player answer for admin monitor
export interface PlayerAnswerUpdate {
  playerId: string;
  playerName: string;
  questionId: string;
  answer: string;
  isCorrect: boolean;
  isPartial: boolean;
}

export type WSServerMessage = 
  | { type: "game_state"; state: GameState }
  | { type: "error"; message: string }
  | { type: "player_joined"; player: Player }
  | { type: "topics_selected"; topics: string[] }
  | { type: "countdown_start"; startTime: number }
  | { type: "quiz_start"; questions: Omit<Question, "correctAnswer">[]; startTime: number }
  | { type: "answer_result"; playerId: string; questionId: string; correct: boolean; newScore: number; partialCredit?: boolean; correctAnswer?: string }
  | { type: "ai_explanation"; questionId: string; explanation: string; correctAnswer: string }
  | { type: "game_end"; winners: Player[]; questions: Question[] }
  | { type: "post_game_insights"; insights: string }
  | { type: "admin_settings"; settings: AdminSettings }
  | { type: "player_typing_update"; playerId: string; playerName: string; questionId: string; isTyping: boolean }
  | { type: "player_answer_update"; playerId: string; playerName: string; questionId: string; answer: string; isCorrect: boolean; isPartial: boolean }
  | { type: "admin_game_monitor"; questions: Question[]; players: Player[]; phase: GamePhase }
  | { type: "game_preparing" }; // Notify clients that game is starting and questions are being prepared
