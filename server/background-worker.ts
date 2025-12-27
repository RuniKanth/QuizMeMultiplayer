import { QuestionPacketStore } from "./question-cache";
import { isCurrentEventsTopic } from "./trivia-api";
import { fetchCurrentEventsQuestions, markQuestionsUsed } from "./current-events-service";
import { generateFallbackQuestions } from "./ai";
import { sharedQuestionMixer, sharedQuestionHistory } from "./trivia-providers";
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

// Use shared singleton instances for deduplication across all question sources
const questionHistoryStore = sharedQuestionHistory;
const questionMixer = sharedQuestionMixer;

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
      
      // Add 80% Current Events questions if that topic is selected (4 out of 5)
      if (hasCurrentEvents) {
        const ceCount = 4; // 80% of 5 questions
        console.log(`[BackgroundWorker] Fetching ${ceCount} Current Events via agentic scraping (80% target)...`);
        
        try {
          const { questions: ceQuestions, subtopic } = await fetchCurrentEventsQuestions(ceCount);
          console.log(`[BackgroundWorker] Got ${ceQuestions.length} questions from ${subtopic}`);
          
          if (ceQuestions.length > 0) {
            const questionsToUse = ceQuestions.slice(0, ceCount);
            questions.push(...questionsToUse);
            // Mark these questions as used to prevent repetition
            markQuestionsUsed(questionsToUse);
          }
        } catch (error) {
          console.error("[BackgroundWorker] Current Events scraping failed:", error);
        }
      }
      
      // Use the new QuestionMixer to fetch remaining questions (~20%)
      const neededCount = 5 - questions.length;
      if (neededCount > 0 && otherTopics.length > 0) {
        console.log(`[BackgroundWorker] Fetching ${neededCount} questions from multiple providers for: ${otherTopics.join(", ")}`);
        
        try {
          const mixedQuestions = await questionMixer.fetchMixedQuestions(otherTopics, neededCount);
          questions.push(...mixedQuestions);
        } catch (error) {
          console.error("[BackgroundWorker] Question mixer failed:", error);
        }
      }
      
      // If we still don't have enough questions, use AI fallback
      if (questions.length < 5) {
        console.log(`[BackgroundWorker] Only have ${questions.length} questions, using fallback...`);
        const neededCount = 5 - questions.length;
        const fallbackTopics = otherTopics.length > 0 ? otherTopics : ["History", "Geography"];
        
        const fallbackData = generateFallbackQuestions(fallbackTopics);
        questions.push(...fallbackData.slice(0, neededCount).map(q => ({
          id: uuidv4(),
          question: q.question,
          correctAnswer: q.correctAnswer,
          type: "text" as const,
        })));
      }
      
      // Store in cache
      this.questionCache.store(topics, questions.slice(0, 5), "ai");
      console.log(`[BackgroundWorker] Successfully cached ${questions.length} questions for: ${topics.join(", ")}`);
      
      // Log history stats
      const stats = questionMixer.getHistoryStats();
      console.log(`[BackgroundWorker] Question history: ${stats.questionsTracked} tracked across ${stats.gamesTracked} games`);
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
    console.log("[BackgroundWorker] Seeding initial questions from multiple providers...");
    
    // Generate 5 topic combinations for more variety (using parallel fetching from multiple APIs)
    for (let i = 0; i < 5; i++) {
      const topics = this.selectRandomTopics(5);
      await this.generateForTopics(topics).catch(err => {
        console.error("[BackgroundWorker] Seed generation error:", err);
      });
      
      // Short delay between batches (providers are fetched in parallel, so rate limits are less of an issue)
      if (i < 4) {
        console.log("[BackgroundWorker] Waiting 5s before next topic set...");
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
    console.log("[BackgroundWorker] Initial seeding complete - ready for games!");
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
