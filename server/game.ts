import { randomUUID } from "crypto";
import type { GameState, Player, Question, InsertPlayer } from "@shared/schema";
import { TOPIC_BANK } from "@shared/schema";

export class GameManager {
  private state: GameState;
  private questionAnswers: Map<string, string> = new Map();

  constructor() {
    this.state = {
      phase: "lobby",
      players: [],
      selectedTopics: [],
      questions: [],
      quizStartTime: null,
      countdownStartTime: null,
    };
  }

  getState(): GameState {
    // Return state with questions stripped of correct answers for security
    // EXCEPT in results phase where players need to see correct answers
    if (this.state.phase === "results") {
      return { ...this.state };
    }
    
    return {
      ...this.state,
      questions: this.state.questions.map(({ id, question }) => ({ 
        id, 
        question, 
        correctAnswer: "" 
      })),
    };
  }

  // Get raw state with answers (only for internal use)
  private getRawState(): GameState {
    return { ...this.state };
  }

  addPlayer(playerData: InsertPlayer): Player | null {
    if (this.state.players.length >= 4) {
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
    return this.state.players.length >= 2 && this.state.players.length <= 4;
  }

  async startGame(): Promise<void> {
    if (!this.canStartGame()) {
      throw new Error("Need 2-4 players to start");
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

  submitAnswer(playerId: string, questionId: string, answer: string): { correct: boolean; newScore: number } {
    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) {
      throw new Error("Player not found");
    }

    // Check if already answered this question
    if (player.answers[questionId]) {
      return { correct: false, newScore: player.score };
    }

    // Store the answer
    player.answers[questionId] = answer;

    // Check if correct
    const correctAnswer = this.questionAnswers.get(questionId);
    if (!correctAnswer) {
      throw new Error("Question not found");
    }

    const isCorrect = answer.trim().toLowerCase() === correctAnswer.toLowerCase();
    
    if (isCorrect) {
      player.score += 1;
    }

    return { correct: isCorrect, newScore: player.score };
  }

  endQuiz(): Player[] {
    this.state.phase = "results";
    
    // Find winners (highest score)
    const maxScore = Math.max(...this.state.players.map((p) => p.score));
    const winners = this.state.players.filter((p) => p.score === maxScore);
    
    return winners;
  }

  getQuestionsWithoutAnswers(): Omit<Question, "correctAnswer">[] {
    return this.state.questions.map(({ id, question }) => ({ id, question }));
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
    };
    this.questionAnswers.clear();
  }

  resetForNewRound(): void {
    // Keep players, reset everything else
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
    };
    this.questionAnswers.clear();
  }
}
