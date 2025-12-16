import { randomUUID } from "crypto";
import type { GameState, Player, Question, InsertPlayer, AdminSettings } from "@shared/schema";
import { TOPIC_BANK } from "@shared/schema";

const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  gameMode: "general_knowledge",
  minPlayers: 2,
  maxPlayers: 4,
  questionCount: 5,
};

export class GameManager {
  private state: GameState;
  private questionAnswers: Map<string, string> = new Map();
  private adminSettings: AdminSettings = { ...DEFAULT_ADMIN_SETTINGS };

  constructor() {
    this.state = {
      phase: "lobby",
      players: [],
      selectedTopics: [],
      questions: [],
      quizStartTime: null,
      countdownStartTime: null,
      adminSettings: this.adminSettings,
    };
  }

  getAdminSettings(): AdminSettings {
    return { ...this.adminSettings };
  }

  updateAdminSettings(settings: Partial<AdminSettings>): AdminSettings {
    this.adminSettings = { ...this.adminSettings, ...settings };
    this.state.adminSettings = this.adminSettings;
    console.log("[GameManager] Admin settings updated:", this.adminSettings);
    return this.adminSettings;
  }

  getState(): GameState {
    // Return state with questions stripped of correct answers for security
    // EXCEPT in results phase where players need to see correct answers
    if (this.state.phase === "results") {
      return { ...this.state };
    }
    
    return {
      ...this.state,
      questions: this.state.questions.map(({ id, question, type, choices }) => ({ 
        id, 
        question, 
        correctAnswer: "",
        type: type || "text",
        choices,
      })),
    };
  }

  // Get raw state with answers (only for internal use)
  private getRawState(): GameState {
    return { ...this.state };
  }

  // Get question with answer for evaluation (internal use only - not exposed to clients)
  getQuestionForEvaluation(questionId: string): Question | null {
    return this.state.questions.find(q => q.id === questionId) || null;
  }

  addPlayer(playerData: InsertPlayer): Player | null {
    if (this.state.players.length >= this.adminSettings.maxPlayers) {
      return null;
    }

    const player: Player = {
      id: randomUUID(),
      name: playerData.name,
      score: 0,
      answers: {},
    };

    this.state.players.push(player);
    return player;
  }

  canStartGame(): boolean {
    const playerCount = this.state.players.length;
    return playerCount >= this.adminSettings.minPlayers && playerCount <= this.adminSettings.maxPlayers;
  }

  getGameMode(): AdminSettings["gameMode"] {
    return this.adminSettings.gameMode;
  }

  getScrapeConfig(): { url?: string; companyName?: string } {
    return {
      url: this.adminSettings.scrapeUrl,
      companyName: this.adminSettings.scrapeCompanyName,
    };
  }

  async startGame(): Promise<void> {
    if (!this.canStartGame()) {
      throw new Error(`Need ${this.adminSettings.minPlayers}-${this.adminSettings.maxPlayers} players to start`);
    }

    // Select 5 random topics
    const shuffled = [...TOPIC_BANK].sort(() => Math.random() - 0.5);
    this.state.selectedTopics = shuffled.slice(0, 5);
    this.state.phase = "topic_reveal";
  }

  // Set pre-generated questions (from cache)
  setQuestions(questions: Question[]): void {
    this.state.questions = questions;
    
    // Store answers for validation
    for (const q of questions) {
      this.questionAnswers.set(q.id, q.correctAnswer.toLowerCase());
    }
  }

  startCountdown(): void {
    this.state.phase = "countdown";
    this.state.countdownStartTime = Date.now();
  }

  startQuiz(): void {
    this.state.phase = "quiz";
    this.state.quizStartTime = Date.now();
  }

  submitAnswer(
    playerId: string,
    questionId: string,
    answer: string,
    aiEvaluation?: { isCorrect: boolean; isPartial: boolean }
  ): { correct: boolean; partial: boolean; pointsAwarded: number; newScore: number } {
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) {
      throw new Error("Player not found");
    }

    // Check if already answered this question
    if (player.answers[questionId]) {
      return { correct: false, partial: false, pointsAwarded: 0, newScore: player.score };
    }

    // Store the answer
    player.answers[questionId] = answer;

    // Check if correct (use AI evaluation if provided, otherwise fall back to simple match)
    let isCorrect: boolean;
    let isPartial: boolean = false;
    
    if (aiEvaluation) {
      // Use AI evaluation result
      isCorrect = aiEvaluation.isCorrect;
      isPartial = aiEvaluation.isPartial;
    } else {
      // Fallback to simple case-insensitive match
      const correctAnswer = this.questionAnswers.get(questionId);
      if (!correctAnswer) {
        throw new Error("Question not found");
      }
      isCorrect = answer.trim().toLowerCase() === correctAnswer.toLowerCase();
    }
    
    // Award points
    let pointsAwarded = 0;
    if (isCorrect) {
      pointsAwarded = 1;
      player.score += 1;
    } else if (isPartial) {
      pointsAwarded = 0.5;
      player.score += 0.5;
    }

    return { correct: isCorrect, partial: isPartial, pointsAwarded, newScore: player.score };
  }

  endQuiz(): Player[] {
    this.state.phase = "results";
    
    // Find winners (highest score)
    const maxScore = Math.max(...this.state.players.map((p) => p.score));
    const winners = this.state.players.filter((p) => p.score === maxScore);
    
    return winners;
  }

  getQuestionsWithoutAnswers(): Omit<Question, "correctAnswer">[] {
    return this.state.questions.map(({ id, question, type, choices }) => ({ 
      id, 
      question, 
      type: type || "text",
      choices,
    }));
  }

  getQuestionCount(): number {
    return this.adminSettings.questionCount;
  }

  // Get questions WITH correct answers (for results display)
  getQuestionsWithAnswers(): Question[] {
    return this.state.questions;
  }

  reset(): void {
    this.state = {
      phase: "lobby",
      players: [],
      selectedTopics: [],
      questions: [],
      quizStartTime: null,
      countdownStartTime: null,
      adminSettings: this.adminSettings,
    };
    this.questionAnswers.clear();
  }

  resetForNewRound(): void {
    const currentPlayers = this.state.players.map(p => ({
      ...p,
      score: 0,
      answers: {},
    }));
    
    this.state = {
      phase: "lobby",
      players: currentPlayers,
      selectedTopics: [],
      questions: [],
      quizStartTime: null,
      countdownStartTime: null,
      adminSettings: this.adminSettings,
    };
    this.questionAnswers.clear();
  }

  // Remove a player by ID and return the remaining player count
  removePlayer(playerId: string): number {
    this.state.players = this.state.players.filter(p => p.id !== playerId);
    return this.state.players.length;
  }

  // Reset game to lobby state (keeps admin settings, clears players/questions)
  resetToLobby(): void {
    this.state = {
      phase: "lobby",
      players: this.state.players, // Keep remaining players
      selectedTopics: [],
      questions: [],
      quizStartTime: null,
      countdownStartTime: null,
      adminSettings: this.adminSettings,
    };
    this.questionAnswers.clear();
  }

  // Get current phase
  getPhase(): string {
    return this.state.phase;
  }

  // Get player count
  getPlayerCount(): number {
    return this.state.players.length;
  }
}
