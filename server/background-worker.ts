import { QuestionPacketStore } from "./question-cache";
import { fetchTriviaQuestions } from "./trivia-api";
import { generateFallbackQuestions } from "./ai";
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
      console.log(`[BackgroundWorker] Fetching verified trivia questions for topics: ${topics.join(", ")}`);
      
      // Fetch verified questions from Open Trivia Database
      const questionData = await fetchTriviaQuestions(topics, 5);
      
      // Convert to Question format with IDs
      const questions: Question[] = questionData.map(q => ({
        id: uuidv4(),
        question: q.question,
        correctAnswer: q.correctAnswer,
        fullAnswer: q.fullAnswer,
      }));
      
      // Store in cache as "ai" source (to maintain compatibility with existing code)
      this.questionCache.store(topics, questions, "ai");
      
      console.log(`[BackgroundWorker] Successfully cached verified questions for: ${topics.join(", ")}`);
    } catch (error) {
      console.error(`[BackgroundWorker] Failed to fetch trivia questions for ${topics.join(", ")}:`, error);
      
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
    
    // Generate only 3 topic combinations to respect Open Trivia DB rate limits (1 req per 5 sec)
    for (let i = 0; i < 3; i++) {
      const topics = this.selectRandomTopics(5);
      // Await to ensure sequential execution and respect rate limits
      await this.generateForTopics(topics).catch(err => {
        console.error("[BackgroundWorker] Seed generation error:", err);
      });
      
      // Wait 30 seconds between topic sets to respect Open Trivia DB rate limit
      // (each topic set makes up to 5 API calls + 1 for fallback = 6 total)
      if (i < 2) { // Don't wait after the last one
        console.log("[BackgroundWorker] Waiting 30s before next topic set...");
        await new Promise(resolve => setTimeout(resolve, 30000));
      }
    }
    console.log("[BackgroundWorker] Initial seeding complete");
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
