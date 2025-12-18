import { QuestionPacketStore } from "./question-cache";
import { fetchTriviaQuestions, isCurrentEventsTopic } from "./trivia-api";
import { fetchCurrentEventsQuestions } from "./current-events-service";
import { generateFallbackQuestions } from "./ai";
import type { Question } from "@shared/schema";
import { v4 as uuidv4 } from "uuid";

const TOPICS = [
  "Current Events",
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
      // Check if Current Events is in the topics - handle with agentic scraping
      const hasCurrentEvents = topics.some(t => isCurrentEventsTopic(t));
      const otherTopics = topics.filter(t => !isCurrentEventsTopic(t));
      
      let questions: Question[] = [];
      
      if (hasCurrentEvents) {
        console.log(`[BackgroundWorker] Fetching Current Events via agentic scraping...`);
        
        try {
          // Fetch current events questions (1 question from random subtopic)
          const { questions: ceQuestions, subtopic } = await fetchCurrentEventsQuestions();
          console.log(`[BackgroundWorker] Got ${ceQuestions.length} questions from ${subtopic}`);
          
          // Take 1 question from current events
          if (ceQuestions.length > 0) {
            questions.push(ceQuestions[0]);
          }
        } catch (error) {
          console.error("[BackgroundWorker] Current Events scraping failed:", error);
        }
      }
      
      // Fetch remaining questions from OpenTriviaDB for other topics
      if (otherTopics.length > 0) {
        const neededCount = 5 - questions.length;
        console.log(`[BackgroundWorker] Fetching ${neededCount} questions from OpenTriviaDB for: ${otherTopics.join(", ")}`);
        
        const triviaData = await fetchTriviaQuestions(otherTopics, neededCount);
        
        const triviaQuestions: Question[] = triviaData.map(q => ({
          id: uuidv4(),
          question: q.question,
          correctAnswer: q.correctAnswer,
          fullAnswer: q.fullAnswer,
          type: q.type,
          choices: q.choices,
        }));
        
        questions.push(...triviaQuestions);
      }
      
      // If we still don't have 5 questions, use fallback
      if (questions.length < 5) {
        console.log(`[BackgroundWorker] Only have ${questions.length} questions, fetching more from OpenTriviaDB...`);
        const neededCount = 5 - questions.length;
        const fallbackTopics = otherTopics.length > 0 ? otherTopics : ["History", "Geography"];
        
        try {
          const moreData = await fetchTriviaQuestions(fallbackTopics, neededCount);
          questions.push(...moreData.map(q => ({
            id: uuidv4(),
            question: q.question,
            correctAnswer: q.correctAnswer,
            fullAnswer: q.fullAnswer,
            type: q.type,
            choices: q.choices,
          })));
        } catch (e) {
          console.error("[BackgroundWorker] Fallback fetch failed:", e);
        }
      }
      
      // Store in cache
      this.questionCache.store(topics, questions.slice(0, 5), "ai");
      console.log(`[BackgroundWorker] Successfully cached ${questions.length} questions for: ${topics.join(", ")}`);
    } catch (error) {
      console.error(`[BackgroundWorker] Failed to fetch questions for ${topics.join(", ")}:`, error);
      
      // Store fallback instead
      const questionData = generateFallbackQuestions(topics);
      const questions: Question[] = questionData.map(q => ({
        id: uuidv4(),
        question: q.question,
        correctAnswer: q.correctAnswer,
        type: "text" as const,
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

  // Select random topics - always includes "Current Events" (at least 20% of questions)
  private selectRandomTopics(count: number): string[] {
    // Always include Current Events to ensure at least 20% of questions are from it
    const otherTopics = TOPICS.filter(t => t !== "Current Events");
    const shuffled = [...otherTopics].sort(() => Math.random() - 0.5);
    // Current Events + (count-1) random other topics
    return ["Current Events", ...shuffled.slice(0, count - 1)];
  }

  // Get cache stats
  getStats() {
    return this.questionCache.getStats();
  }
}
