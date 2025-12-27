import type { Question } from "@shared/schema";
import { generateQuestionsWithModel, generateWithFallback, getAvailableModels, isModelAvailable, type AIModel } from "./multi-model-client";
import { sharedQuestionMixer, sharedQuestionHistory } from "./trivia-providers";
import { fetchCurrentEventsQuestions, markQuestionsUsed } from "./current-events-service";
import { validateAndFixQuestions } from "./question-validator";
import { randomUUID } from "crypto";

interface QuestionPacket {
  id: string;
  questions: Question[];
  ceQuestions: Question[];  // Current Events questions (20%)
  triviaQuestions: Question[];  // Trivia questions (80%)
  topics: string[];
  generatedAt: number;
  model: AIModel | "mixed";
}

interface OrchestratorStats {
  packetsReady: number;
  totalGenerated: number;
  geminiCalls: number;
  openaiCalls: number;
  failedCalls: number;
}

export class QuestionOrchestrator {
  private packetBuffer: QuestionPacket[] = [];
  private isGenerating = false;
  private stats: OrchestratorStats = {
    packetsReady: 0,
    totalGenerated: 0,
    geminiCalls: 0,
    openaiCalls: 0,
    failedCalls: 0,
  };
  
  // Use shared singletons for question deduplication across all sources
  private questionHistory = sharedQuestionHistory;
  private questionMixer = sharedQuestionMixer;
  
  private readonly TARGET_BUFFER_SIZE = 3;
  private readonly QUESTIONS_PER_PACKET = 15;

  constructor() {
    console.log("[Orchestrator] Initialized with target buffer:", this.TARGET_BUFFER_SIZE);
  }

  async startBackgroundGeneration(): Promise<void> {
    if (this.isGenerating) {
      console.log("[Orchestrator] Already generating, skipping...");
      return;
    }

    this.isGenerating = true;
    console.log("[Orchestrator] Starting background generation...");

    try {
      while (this.packetBuffer.length < this.TARGET_BUFFER_SIZE) {
        await this.generatePacketsConcurrently();
        
        if (this.packetBuffer.length < this.TARGET_BUFFER_SIZE) {
          await this.sleep(2000);
        }
      }
      
      console.log(`[Orchestrator] Buffer full: ${this.packetBuffer.length} packets ready`);
    } finally {
      this.isGenerating = false;
    }
  }

  private async generatePacketsConcurrently(): Promise<void> {
    const availableModels = getAvailableModels();
    
    if (availableModels.length === 0) {
      console.warn("[Orchestrator] No AI models available! Using fallback trivia providers only.");
      // Still proceed with generation using just trivia APIs
    } else {
      console.log(`[Orchestrator] Available models: ${availableModels.join(", ")}`);
    }

    const packetsNeeded = this.TARGET_BUFFER_SIZE - this.packetBuffer.length;
    if (packetsNeeded <= 0) return;

    console.log(`[Orchestrator] Generating ${packetsNeeded} packets concurrently...`);

    const allTopics = ["Sports", "Entertainment", "History", "Geography", "Civics", "Technology", "Business"];
    
    const generationPromises: Promise<QuestionPacket | null>[] = [];
    
    for (let i = 0; i < packetsNeeded; i++) {
      const shuffledTopics = [...allTopics].sort(() => Math.random() - 0.5);
      const selectedTopics = ["Current Events", ...shuffledTopics.slice(0, 4)];
      
      // Select model, defaulting to openai if no models available
      const model: AIModel = availableModels.length > 0 
        ? availableModels[i % availableModels.length] 
        : "openai";
      
      generationPromises.push(
        this.generateSinglePacket(selectedTopics, model)
      );
    }

    const results = await Promise.allSettled(generationPromises);
    
    for (const result of results) {
      if (result.status === "fulfilled" && result.value) {
        this.packetBuffer.push(result.value);
        this.stats.packetsReady++;
        console.log(`[Orchestrator] Packet added to buffer (${this.packetBuffer.length}/${this.TARGET_BUFFER_SIZE})`);
      } else if (result.status === "rejected") {
        this.stats.failedCalls++;
        console.error("[Orchestrator] Packet generation failed:", result.reason);
      }
    }
  }

  private async generateSinglePacket(topics: string[], preferredModel: AIModel): Promise<QuestionPacket | null> {
    const ceQuestions: Question[] = [];
    const triviaQuestions: Question[] = [];
    
    try {
      // Step 1: Get Current Events questions via Gemini auto-sourcing (20% of questions)
      // For a 5-question game, this means 1 CE question
      const ceCount = Math.max(1, Math.ceil(this.QUESTIONS_PER_PACKET * 0.2));
      
      console.log(`[Orchestrator:${preferredModel}] Fetching ${ceCount} Current Events questions (20% target)...`);
      
      // Fetch multiple CE questions at once
      try {
        const { questions: fetchedCeQuestions } = await fetchCurrentEventsQuestions(ceCount);
        if (fetchedCeQuestions.length > 0) {
          const questionsToUse = fetchedCeQuestions.slice(0, ceCount);
          ceQuestions.push(...questionsToUse);
          // Mark CE questions as used immediately to prevent duplicates in concurrent packets
          markQuestionsUsed(questionsToUse);
          console.log(`[Orchestrator:${preferredModel}] Got ${questionsToUse.length} CE questions`);
        }
      } catch (error) {
        console.warn(`[Orchestrator:${preferredModel}] CE questions failed:`, error);
      }
      
      // Step 2: Get trivia questions from providers (fills the remaining ~80%)
      const triviaCount = Math.max(1, Math.ceil(this.QUESTIONS_PER_PACKET * 0.8));
      const otherTopics = topics.filter(t => t !== "Current Events");
      
      console.log(`[Orchestrator:${preferredModel}] Fetching ${triviaCount} trivia questions (80% target)...`);
      try {
        const mixedQuestions = await this.questionMixer.fetchMixedQuestions(otherTopics, triviaCount);
        triviaQuestions.push(...mixedQuestions);
        console.log(`[Orchestrator:${preferredModel}] Got ${mixedQuestions.length} trivia questions`);
      } catch (error) {
        console.warn(`[Orchestrator:${preferredModel}] Trivia fetch failed:`, error);
      }
      
      // Step 3: Generate additional trivia questions using AI if needed
      const allQuestions = [...ceQuestions, ...triviaQuestions];
      const aiCount = this.QUESTIONS_PER_PACKET - allQuestions.length;
      if (aiCount > 0 && isModelAvailable(preferredModel)) {
        console.log(`[Orchestrator:${preferredModel}] Generating ${aiCount} AI trivia questions...`);
        
        // Create content prompt from topics
        const topicContent = otherTopics.map(t => `Topic: ${t}. Generate interesting trivia questions about ${t}.`).join('\n');
        
        try {
          const aiQuestions = await generateQuestionsWithModel(
            topicContent,
            aiCount,
            preferredModel,
            otherTopics.join(", ")
          );
          triviaQuestions.push(...aiQuestions);
          
          if (preferredModel === "gemini") {
            this.stats.geminiCalls++;
          } else {
            this.stats.openaiCalls++;
          }
          
          console.log(`[Orchestrator:${preferredModel}] AI generated ${aiQuestions.length} trivia questions`);
        } catch (error) {
          console.warn(`[Orchestrator:${preferredModel}] AI generation failed:`, error);
        }
      }

      const totalQuestions = ceQuestions.length + triviaQuestions.length;
      if (totalQuestions < 5) {
        console.warn(`[Orchestrator:${preferredModel}] Only got ${totalQuestions} questions (${ceQuestions.length} CE + ${triviaQuestions.length} trivia), discarding packet`);
        return null;
      }

      this.stats.totalGenerated += totalQuestions;
      console.log(`[Orchestrator:${preferredModel}] Packet ready: ${ceQuestions.length} CE + ${triviaQuestions.length} trivia = ${totalQuestions} total`);
      
      return {
        id: randomUUID(),
        questions: [...ceQuestions, ...triviaQuestions],
        ceQuestions,
        triviaQuestions,
        topics,
        generatedAt: Date.now(),
        model: preferredModel,
      };
      
    } catch (error) {
      console.error(`[Orchestrator:${preferredModel}] Failed to generate packet:`, error);
      this.stats.failedCalls++;
      return null;
    }
  }

  async getReadyPacket(questionCount: number): Promise<QuestionPacket | null> {
    if (this.packetBuffer.length === 0) {
      console.log("[Orchestrator] No packets ready!");
      return null;
    }

    const packet = this.packetBuffer.shift()!;
    this.stats.packetsReady = this.packetBuffer.length;
    
    // CRITICAL: Enforce 20% CE / 80% trivia ratio when selecting questions
    const ceCount = Math.max(1, Math.ceil(questionCount * 0.2));  // e.g., 1 out of 5
    const triviaCount = questionCount - ceCount;                   // e.g., 4 out of 5
    
    // Select from CE and trivia pools with proper ratio
    const selectedCe = packet.ceQuestions.slice(0, ceCount);
    const selectedTrivia = packet.triviaQuestions.slice(0, triviaCount);
    
    // If we don't have enough of one type, fill from the other
    let finalQuestions: Question[] = [...selectedCe, ...selectedTrivia];
    
    if (finalQuestions.length < questionCount) {
      // Fill shortage from whichever pool has more
      const shortage = questionCount - finalQuestions.length;
      if (selectedCe.length < ceCount && packet.triviaQuestions.length > triviaCount) {
        finalQuestions.push(...packet.triviaQuestions.slice(triviaCount, triviaCount + shortage));
      } else if (selectedTrivia.length < triviaCount && packet.ceQuestions.length > ceCount) {
        finalQuestions.push(...packet.ceQuestions.slice(ceCount, ceCount + shortage));
      }
    }
    
    // Validate and fix questions that should be multiple choice but are missing choices
    finalQuestions = await validateAndFixQuestions(finalQuestions);
    
    // Shuffle the final questions so CE and trivia are mixed
    finalQuestions = finalQuestions.sort(() => Math.random() - 0.5);
    
    packet.questions = finalQuestions;
    
    console.log(`[Orchestrator] Served packet: ${selectedCe.length} CE (20%) + ${selectedTrivia.length} trivia (80%) = ${finalQuestions.length} questions`);

    this.triggerBackgroundRefill();

    return packet;
  }

  private triggerBackgroundRefill(): void {
    if (this.packetBuffer.length < this.TARGET_BUFFER_SIZE && !this.isGenerating) {
      console.log("[Orchestrator] Triggering background refill...");
      this.startBackgroundGeneration().catch(err => {
        console.error("[Orchestrator] Background refill failed:", err);
      });
    }
  }

  hasReadyPackets(): boolean {
    return this.packetBuffer.length > 0;
  }

  getBufferStatus(): { ready: number; target: number; isGenerating: boolean } {
    return {
      ready: this.packetBuffer.length,
      target: this.TARGET_BUFFER_SIZE,
      isGenerating: this.isGenerating,
    };
  }

  getStats(): OrchestratorStats {
    return { ...this.stats };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const globalOrchestrator = new QuestionOrchestrator();
