import { v4 as uuidv4 } from "uuid";
import type { Question, QuestionType } from "@shared/schema";

export interface NormalizedQuestion {
  id: string;
  question: string;
  correctAnswer: string;
  fullAnswer?: string;
  type: QuestionType;
  choices?: string[];
  category: string;
  provider: "opentdb" | "thetriviaapi" | "jservice" | "current_events" | "ai";
  hash: string;
}

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function decodeHTMLEntities(text: string): string {
  const entities: Record<string, string> = {
    '&quot;': '"',
    '&#039;': "'",
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&rsquo;': "'",
    '&ldquo;': '"',
    '&rdquo;': '"',
    '&hellip;': '...',
    '&ndash;': '–',
    '&mdash;': '—',
  };
  
  let decoded = text;
  for (const [entity, char] of Object.entries(entities)) {
    decoded = decoded.replace(new RegExp(entity, 'g'), char);
  }
  decoded = decoded.replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num)));
  decoded = decoded.replace(/&#x([0-9A-Fa-f]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  
  return decoded;
}

export function generateQuestionHash(question: string, answer: string): string {
  const normalized = (question + answer).toLowerCase().replace(/[^a-z0-9]/g, '');
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

const OPENTDB_CATEGORY_MAP: Record<string, number[]> = {
  "Sports": [21],
  "Entertainment": [11, 12, 14, 15, 16, 31, 32],
  "Lifestyle": [17, 27],
  "History": [23],
  "Geography": [22],
  "Civics": [24],
  "Technology": [18, 30],
  "Business": [9],
  "Stock Market": [9],
};

export async function fetchFromOpenTDB(topics: string[], count: number): Promise<NormalizedQuestion[]> {
  const allQuestions: NormalizedQuestion[] = [];
  
  try {
    // Get unique category IDs for each topic to ensure diversity
    const categoryIds: number[] = [];
    for (const topic of topics) {
      const ids = OPENTDB_CATEGORY_MAP[topic];
      if (ids) {
        categoryIds.push(ids[Math.floor(Math.random() * ids.length)]);
      }
    }
    
    if (categoryIds.length === 0) {
      categoryIds.push(9, 22, 23); // General, Geography, History as fallback
    }
    
    // Fetch from MULTIPLE categories in parallel for topic diversity
    const uniqueCategories = Array.from(new Set(categoryIds)).slice(0, 3); // Max 3 categories
    const questionsPerCategory = Math.ceil(count / uniqueCategories.length) + 2;
    
    console.log(`[OpenTDB] Fetching from ${uniqueCategories.length} categories: ${uniqueCategories.join(", ")}`);
    
    const fetchPromises = uniqueCategories.map(async (categoryId) => {
      try {
        const url = new URL('https://opentdb.com/api.php');
        url.searchParams.set('amount', Math.min(questionsPerCategory, 15).toString());
        url.searchParams.set('category', categoryId.toString());
        url.searchParams.set('type', 'multiple');
        
        const response = await fetch(url.toString());
        if (!response.ok) {
          console.error(`[OpenTDB] HTTP error for category ${categoryId}: ${response.status}`);
          return [];
        }
        
        const data = await response.json();
        if (data.response_code !== 0) {
          console.error(`[OpenTDB] API error code for category ${categoryId}: ${data.response_code}`);
          return [];
        }
        
        const questions: NormalizedQuestion[] = [];
        for (const q of data.results) {
          const decodedQuestion = decodeHTMLEntities(q.question);
          const correctAnswer = decodeHTMLEntities(q.correct_answer);
          const incorrectAnswers = q.incorrect_answers.map(decodeHTMLEntities);
          const allChoices = shuffleArray([correctAnswer, ...incorrectAnswers]);
          
          questions.push({
            id: uuidv4(),
            question: decodedQuestion,
            correctAnswer,
            fullAnswer: correctAnswer,
            type: "multiple_choice",
            choices: allChoices,
            category: q.category,
            provider: "opentdb",
            hash: generateQuestionHash(decodedQuestion, correctAnswer),
          });
        }
        return questions;
      } catch (error) {
        console.error(`[OpenTDB] Error for category ${categoryId}:`, error);
        return [];
      }
    });
    
    const results = await Promise.all(fetchPromises);
    for (const questions of results) {
      allQuestions.push(...questions);
    }
    
    console.log(`[OpenTDB] Fetched ${allQuestions.length} questions from ${uniqueCategories.length} categories`);
  } catch (error) {
    console.error('[OpenTDB] Error:', error);
  }
  
  return shuffleArray(allQuestions).slice(0, count);
}

const TRIVIAAPI_CATEGORY_MAP: Record<string, string[]> = {
  "Sports": ["sport_and_leisure"],
  "Entertainment": ["film_and_tv", "music", "arts_and_literature"],
  "Lifestyle": ["food_and_drink", "general_knowledge"],
  "History": ["history"],
  "Geography": ["geography"],
  "Civics": ["society_and_culture"],
  "Technology": ["science"],
  "Business": ["general_knowledge"],
  "Stock Market": ["general_knowledge"],
};

export async function fetchFromTheTriviaAPI(topics: string[], count: number): Promise<NormalizedQuestion[]> {
  const allQuestions: NormalizedQuestion[] = [];
  
  try {
    const categories: string[] = [];
    for (const topic of topics) {
      const cats = TRIVIAAPI_CATEGORY_MAP[topic];
      if (cats) {
        // Pick one random category per topic for diversity
        categories.push(cats[Math.floor(Math.random() * cats.length)]);
      }
    }
    
    const uniqueCategories = Array.from(new Set(categories)).slice(0, 3); // Max 3 categories
    if (uniqueCategories.length === 0) {
      uniqueCategories.push("general_knowledge", "geography", "history");
    }
    
    const questionsPerCategory = Math.ceil(count / uniqueCategories.length) + 2;
    
    console.log(`[TheTriviaAPI] Fetching from ${uniqueCategories.length} categories: ${uniqueCategories.join(", ")}`);
    
    const fetchPromises = uniqueCategories.map(async (category) => {
      try {
        const url = `https://the-trivia-api.com/v2/questions?limit=${Math.min(questionsPerCategory, 15)}&categories=${category}`;
        
        const response = await fetch(url);
        if (!response.ok) {
          console.error(`[TheTriviaAPI] HTTP error for ${category}: ${response.status}`);
          return [];
        }
        
        const data = await response.json();
        const questions: NormalizedQuestion[] = [];
        
        for (const q of data) {
          const allChoices = shuffleArray([q.correctAnswer, ...q.incorrectAnswers]);
          
          questions.push({
            id: uuidv4(),
            question: q.question.text,
            correctAnswer: q.correctAnswer,
            fullAnswer: q.correctAnswer,
            type: "multiple_choice",
            choices: allChoices,
            category: q.category,
            provider: "thetriviaapi",
            hash: generateQuestionHash(q.question.text, q.correctAnswer),
          });
        }
        return questions;
      } catch (error) {
        console.error(`[TheTriviaAPI] Error for ${category}:`, error);
        return [];
      }
    });
    
    const results = await Promise.all(fetchPromises);
    for (const questions of results) {
      allQuestions.push(...questions);
    }
    
    console.log(`[TheTriviaAPI] Fetched ${allQuestions.length} questions from ${uniqueCategories.length} categories`);
  } catch (error) {
    console.error('[TheTriviaAPI] Error:', error);
  }
  
  return shuffleArray(allQuestions).slice(0, count);
}

const JSERVICE_CATEGORIES = [
  "history", "science", "geography", "literature", "sports", 
  "pop culture", "world", "television", "music", "movies",
  "food", "animals", "art", "language", "business"
];

export async function fetchFromJService(topics: string[], count: number): Promise<NormalizedQuestion[]> {
  const questions: NormalizedQuestion[] = [];
  
  try {
    const offset = Math.floor(Math.random() * 50000);
    const url = `https://jservice.io/api/clues?offset=${offset}`;
    
    console.log(`[jService] Fetching questions with offset ${offset}`);
    
    const response = await fetch(url);
    if (!response.ok) {
      console.error(`[jService] HTTP error: ${response.status}`);
      return [];
    }
    
    const data = await response.json();
    
    for (const clue of data) {
      if (!clue.question || !clue.answer || clue.question.length < 10) {
        continue;
      }
      
      let answer = clue.answer
        .replace(/<[^>]*>/g, '')
        .replace(/\\/g, '')
        .replace(/^(what is |who is |what are |who are )/i, '')
        .trim();
      
      if (answer.length < 1 || answer.length > 100) {
        continue;
      }
      
      questions.push({
        id: uuidv4(),
        question: clue.question,
        correctAnswer: answer,
        fullAnswer: answer,
        type: "text",
        category: clue.category?.title || "Jeopardy",
        provider: "jservice",
        hash: generateQuestionHash(clue.question, answer),
      });
      
      if (questions.length >= count * 3) {
        break;
      }
    }
    
    console.log(`[jService] Fetched ${questions.length} questions`);
  } catch (error) {
    console.error('[jService] Error:', error);
  }
  
  return shuffleArray(questions).slice(0, count);
}

export class QuestionHistoryStore {
  private usedHashes: Set<string> = new Set();
  private gameHistory: string[][] = [];
  private readonly MAX_GAMES = 50;
  private readonly MAX_HASHES = 500;

  isUsed(hash: string): boolean {
    return this.usedHashes.has(hash);
  }

  markUsed(hashes: string[]): void {
    this.gameHistory.push(hashes);
    for (const hash of hashes) {
      this.usedHashes.add(hash);
    }
    
    while (this.gameHistory.length > this.MAX_GAMES) {
      const oldHashes = this.gameHistory.shift();
      if (oldHashes) {
        for (const hash of oldHashes) {
          const stillUsed = this.gameHistory.some(game => game.includes(hash));
          if (!stillUsed) {
            this.usedHashes.delete(hash);
          }
        }
      }
    }
    
    if (this.usedHashes.size > this.MAX_HASHES) {
      console.log(`[QuestionHistory] Trimming history from ${this.usedHashes.size} to ${this.MAX_HASHES}`);
      const toRemove = this.usedHashes.size - this.MAX_HASHES;
      const hashArray = Array.from(this.usedHashes);
      for (let i = 0; i < toRemove && i < hashArray.length; i++) {
        this.usedHashes.delete(hashArray[i]);
      }
    }
    
    console.log(`[QuestionHistory] Tracked ${this.usedHashes.size} unique questions across ${this.gameHistory.length} games`);
  }

  getStats(): { gamesTracked: number; questionsTracked: number } {
    return {
      gamesTracked: this.gameHistory.length,
      questionsTracked: this.usedHashes.size,
    };
  }

  clear(): void {
    this.usedHashes.clear();
    this.gameHistory = [];
    console.log("[QuestionHistory] Cleared all history");
  }
}

export class QuestionMixer {
  private historyStore: QuestionHistoryStore;
  
  constructor(historyStore: QuestionHistoryStore) {
    this.historyStore = historyStore;
  }

  async fetchMixedQuestions(topics: string[], count: number): Promise<Question[]> {
    console.log(`[QuestionMixer] Fetching ${count} unique questions for: ${topics.join(", ")}`);
    
    const targetCount = count * 3;
    
    const [opentdbQuestions, triviaApiQuestions, jserviceQuestions] = await Promise.all([
      fetchFromOpenTDB(topics, Math.ceil(targetCount * 0.4)).catch(() => []),
      fetchFromTheTriviaAPI(topics, Math.ceil(targetCount * 0.35)).catch(() => []),
      fetchFromJService(topics, Math.ceil(targetCount * 0.25)).catch(() => []),
    ]);
    
    const allQuestions = shuffleArray([
      ...opentdbQuestions,
      ...triviaApiQuestions,
      ...jserviceQuestions,
    ]);
    
    console.log(`[QuestionMixer] Total fetched: ${allQuestions.length} (OpenTDB: ${opentdbQuestions.length}, TriviaAPI: ${triviaApiQuestions.length}, jService: ${jserviceQuestions.length})`);
    
    const uniqueQuestions: NormalizedQuestion[] = [];
    const seenHashes = new Set<string>();
    
    for (const q of allQuestions) {
      if (seenHashes.has(q.hash)) {
        continue;
      }
      
      if (!this.historyStore.isUsed(q.hash)) {
        uniqueQuestions.push(q);
        seenHashes.add(q.hash);
      }
      
      if (uniqueQuestions.length >= count) {
        break;
      }
    }
    
    if (uniqueQuestions.length < count) {
      console.log(`[QuestionMixer] Only ${uniqueQuestions.length} unique questions found, backfilling with least-recently-used`);
      
      for (const q of allQuestions) {
        if (!seenHashes.has(q.hash)) {
          uniqueQuestions.push(q);
          seenHashes.add(q.hash);
        }
        if (uniqueQuestions.length >= count) {
          break;
        }
      }
    }
    
    const finalQuestions = uniqueQuestions.slice(0, count);
    
    const targetMC = Math.ceil(count * 0.75);
    let mcCount = 0;
    
    const mcQuestions = finalQuestions.filter(q => q.type === "multiple_choice" && q.choices);
    const textQuestions = finalQuestions.filter(q => q.type === "text" || !q.choices);
    
    const orderedQuestions: NormalizedQuestion[] = [];
    
    for (const q of mcQuestions) {
      if (mcCount < targetMC) {
        orderedQuestions.push(q);
        mcCount++;
      } else {
        orderedQuestions.push({ ...q, type: "text", choices: undefined });
      }
    }
    
    orderedQuestions.push(...textQuestions);
    
    const shuffledFinal = shuffleArray(orderedQuestions).slice(0, count);
    
    const usedHashes = shuffledFinal.map(q => q.hash);
    this.historyStore.markUsed(usedHashes);
    
    const result: Question[] = shuffledFinal.map(q => ({
      id: q.id,
      question: q.question,
      correctAnswer: q.correctAnswer,
      fullAnswer: q.fullAnswer,
      type: q.type,
      choices: q.choices,
    }));
    
    const finalMCCount = result.filter(q => q.type === "multiple_choice").length;
    console.log(`[QuestionMixer] Final: ${result.length} questions (${finalMCCount} MC, ${result.length - finalMCCount} text)`);
    
    return result;
  }

  getHistoryStats() {
    return this.historyStore.getStats();
  }
}

// Shared singleton instances for deduplication across all question sources
export const sharedQuestionHistory = new QuestionHistoryStore();
export const sharedQuestionMixer = new QuestionMixer(sharedQuestionHistory);
