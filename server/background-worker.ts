import { QuestionPacketStore } from "./question-cache";
import { searchNewsForTopics, generateAIQuestions, generateFallbackQuestions } from "./ai";
import type { Question } from "@shared/schema";
import { v4 as uuidv4 } from "uuid";

const TOPICS = [
  "Current News",
  "Sports",
  "Entertainment",
  "Lifestyle",
  "History",
  "Geography",
  "Civics",
  "Technology",
  "Business",
  "Stock Market",
];

export class BackgroundWorker {
  private questionCache: QuestionPacketStore;
  private isRunning = false;
  private interval: NodeJS.Timeout | null = null;
  private generationInProgress = new Set<string>();

  constructor(questionCache: QuestionPacketStore) {
    this.questionCache = questionCache;
  }

  // Start the background worker
  start(): void {
    if (this.isRunning) {
      console.log("[BackgroundWorker] Already running");
      return;
    }

    this.isRunning = true;
    console.log("[BackgroundWorker] Starting...");

    // Initial seed - generate a few random topic combinations
    this.seedInitialQuestions();

    // Run every 15 minutes to refresh stale packets
    this.interval = setInterval(() => {
      this.refreshStalePackets();
    }, 15 * 60 * 1000);

    // Also cleanup expired packets every hour
    setInterval(() => {
      this.questionCache.cleanup();
    }, 60 * 60 * 1000);
  }

  // Stop the background worker
  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    this.isRunning = false;
    console.log("[BackgroundWorker] Stopped");
  }

  // Generate questions for a specific topic combination
  async generateForTopics(topics: string[]): Promise<void> {
    const key = [...topics].sort().join("-");
    
    if (this.generationInProgress.has(key)) {
      console.log(`[BackgroundWorker] Generation already in progress for: ${topics.join(", ")}`);
      return;
    }

    this.generationInProgress.add(key);

    try {
      console.log(`[BackgroundWorker] Generating questions for topics: ${topics.join(", ")}`);
      
      // Search for news
      const { content } = await searchNewsForTopics(topics);
      
      // Generate AI questions from news
      const questionData = await generateAIQuestions(content, topics);
      
      // Convert to Question format with IDs
      const questions: Question[] = questionData.map(q => ({
        id: uuidv4(),
        question: q.question,
        correctAnswer: q.correctAnswer,
      }));
      
      // Store in cache
      this.questionCache.store(topics, questions, "ai");
      
      console.log(`[BackgroundWorker] Successfully cached AI questions for: ${topics.join(", ")}`);
    } catch (error) {
      console.error(`[BackgroundWorker] Failed to generate AI questions for ${topics.join(", ")}:`, error);
      
      // Store fallback instead
      const questionData = generateFallbackQuestions(topics);
      const questions: Question[] = questionData.map(q => ({
        id: uuidv4(),
        question: q.question,
        correctAnswer: q.correctAnswer,
      }));
      
      this.questionCache.store(topics, questions, "fallback");
      console.log(`[BackgroundWorker] Cached fallback questions for: ${topics.join(", ")}`);
    } finally {
      this.generationInProgress.delete(key);
    }
  }

  // Seed initial questions on startup
  private async seedInitialQuestions(): Promise<void> {
    console.log("[BackgroundWorker] Seeding initial questions...");
    
    // Generate 10 random topic combinations for variety
    for (let i = 0; i < 10; i++) {
      const topics = this.selectRandomTopics(5);
      // Don't await - run in background
      this.generateForTopics(topics).catch(err => {
        console.error("[BackgroundWorker] Seed generation error:", err);
      });
      
      // Stagger requests to avoid overwhelming APIs
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  // Refresh stale packets
  private async refreshStalePackets(): Promise<void> {
    const stats = this.questionCache.getStats();
    console.log(`[BackgroundWorker] Cache stats - Total: ${stats.total}, Fresh: ${stats.fresh}, Stale: ${stats.stale}`);
    
    if (stats.stale > 0) {
      const cachedTopics = this.questionCache.getAllCachedTopics();
      
      for (const topics of cachedTopics) {
        if (this.questionCache.needsRefresh(topics)) {
          console.log(`[BackgroundWorker] Refreshing stale packet for: ${topics.join(", ")}`);
          // Don't await - run in background
          this.generateForTopics(topics).catch(err => {
            console.error("[BackgroundWorker] Refresh error:", err);
          });
        }
      }
    }
  }

  // Select random topics
  private selectRandomTopics(count: number): string[] {
    const shuffled = [...TOPICS].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  // Get cache stats
  getStats() {
    return this.questionCache.getStats();
  }
}
