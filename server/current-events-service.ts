import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import type { Question, CurrentEventsSubtopic, QuestionType } from "@shared/schema";
import { CURRENT_EVENTS_SUBTOPICS } from "@shared/schema";
import { randomUUID } from "crypto";
import { sharedQuestionHistory, generateQuestionHash } from "./trivia-providers";

const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Perplexity client for real-time news retrieval
const perplexity = new OpenAI({
  apiKey: process.env.PERPLEXITY_API_KEY,
  baseURL: "https://api.perplexity.ai",
});

// Shuffle array using Fisher-Yates algorithm
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function isQuestionUsed(question: string, answer: string): boolean {
  const hash = generateQuestionHash(question, answer);
  return sharedQuestionHistory.isUsed(hash);
}

// Normalize answer text for comparison
function normalizeAnswer(text: string): string {
  return text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Check if two answers are potentially the same thing
function answersOverlap(a: string, b: string): boolean {
  const normA = normalizeAnswer(a);
  const normB = normalizeAnswer(b);
  
  if (normA === normB) return true;
  if (normA.includes(normB) || normB.includes(normA)) return true;
  
  const wordsA = normA.split(' ');
  const wordsB = normB.split(' ');
  
  if (wordsA[0] === wordsB[0] && wordsA.length > 1 && wordsB.length > 1) {
    const hasNumberA = wordsA.some(w => /^\d+$/.test(w));
    const hasNumberB = wordsB.some(w => /^\d+$/.test(w));
    if (hasNumberA || hasNumberB) return true;
  }
  
  return false;
}

// Validate wrong answers to remove overlaps
function validateWrongAnswers(correctAnswer: string, wrongAnswers: string[]): string[] {
  const validWrong: string[] = [];
  
  for (const wrong of wrongAnswers) {
    if (!answersOverlap(correctAnswer, wrong)) {
      const overlapsWithExisting = validWrong.some(existing => answersOverlap(existing, wrong));
      if (!overlapsWithExisting) {
        validWrong.push(wrong);
      }
    }
  }
  
  return validWrong;
}

// Parse questions from AI response
function parseQuestionsFromResponse(responseText: string, targetCount: number): any[] {
  const jsonMatch = responseText.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    throw new Error("No JSON array found in response");
  }
  
  const parsed = JSON.parse(jsonMatch[0]);
  
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("Invalid response format - expected non-empty array");
  }
  
  return parsed;
}

// Convert parsed questions to Question format with validation
function convertToQuestions(parsed: any[], targetCount: number): Question[] {
  const rawQuestions: Question[] = [];
  
  for (const q of parsed) {
    if (!q.question || !q.correctAnswer) continue;
    if (isQuestionUsed(q.question, q.correctAnswer)) continue;
    
    const rawWrongAnswers = q.wrongAnswers || [];
    const validatedWrong = validateWrongAnswers(q.correctAnswer, rawWrongAnswers);
    
    if (validatedWrong.length < rawWrongAnswers.length) {
      console.log(`[CurrentEvents] Filtered overlapping answers for: "${q.question}"`);
    }
    
    const allChoices = validatedWrong.length >= 3 
      ? shuffleArray([q.correctAnswer, ...validatedWrong.slice(0, 3)])
      : undefined;
    
    rawQuestions.push({
      id: randomUUID(),
      question: q.question,
      correctAnswer: q.correctAnswer,
      fullAnswer: q.fullAnswer || q.correctAnswer,
      explanation: q.explanation,
      type: "text" as QuestionType,
      choices: allChoices,
    });
  }
  
  // If we have more than target, randomly select
  if (rawQuestions.length > targetCount) {
    console.log(`[CurrentEvents] Got ${rawQuestions.length} questions, randomly selecting ${targetCount}`);
    return shuffleArray(rawQuestions).slice(0, targetCount);
  }
  
  return rawQuestions;
}

// Apply 75% multiple choice ratio
function applyMCRatio(questions: Question[]): Question[] {
  const targetMC = Math.ceil(questions.length * 0.75);
  let mcCount = 0;
  
  return questions.map((q) => {
    if (mcCount < targetMC && q.choices && q.choices.length >= 4) {
      mcCount++;
      return { ...q, type: "multiple_choice" as QuestionType };
    } else {
      const { choices, ...rest } = q;
      return { ...rest, type: "text" as QuestionType };
    }
  });
}

// Build the prompt for current events questions
function buildCurrentEventsPrompt(count: number): string {
  const today = new Date();
  const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
  const todayStr = today.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const thirtyDaysAgoStr = thirtyDaysAgo.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const currentYear = today.getFullYear();
  const randomSeed = Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
  
  return `You are a current events trivia expert. Generate exactly ${count} UNIQUE, ACCURATE trivia questions about events from the LAST 30 DAYS.

TODAY'S DATE: ${todayStr}
CURRENT YEAR: ${currentYear}
VALID DATE RANGE: ${thirtyDaysAgoStr} to ${todayStr}
Session ID: ${randomSeed}

CATEGORY DISTRIBUTION (IMPORTANT):
Generate questions from these 4 categories with roughly equal distribution:
1. GENERAL NEWS - World news, breaking stories, major events, disasters, international affairs
2. ENTERTAINMENT - Movies, TV shows, celebrities, music, streaming, awards, pop culture
3. SPORTS - Games, scores, athletes, teams, tournaments, championships, trades
4. POLITICS - Government, elections, policy, lawmakers, political events, legislation

CRITICAL REQUIREMENTS:
1. Questions MUST be about events that occurred between ${thirtyDaysAgoStr} and ${todayStr}
2. DO NOT create questions about events older than 30 days
3. ANTI-HALLUCINATION: Only create questions about events you are 100% CERTAIN actually happened
4. DO NOT invent, fabricate, or speculate about events - if unsure, skip that topic
5. DO NOT create questions about future scheduled events as if they already happened
6. Each answer should be 1-3 words maximum (names, numbers, teams, etc.)
7. Include a "category" field with one of: "General News", "Entertainment", "Sports", "Politics"
8. IMPORTANT: If a question mentions a date or month, ALWAYS include the year (e.g., "December 2024" NOT just "December")

ANSWER QUALITY RULES:
- Use CANONICAL/OFFICIAL names only (e.g., "Avatar: Fire and Ash" NOT "Avatar 3")
- Wrong answers must be COMPLETELY DIFFERENT from the correct answer
- All 4 answer options must be MUTUALLY EXCLUSIVE
- For movies: use the full official title
- For people: use "Last Name" only (e.g., "Trump" not "Donald Trump")
- For teams: use the common team name (e.g., "Lakers" not "LA Lakers")
- When referencing dates: ALWAYS include the year to avoid confusion (e.g., "on December 15, 2024" NOT "on December 15")

Return ONLY a valid JSON array with exactly ${count} objects:
[
  {
    "question": "Which team won [specific recent event]?",
    "correctAnswer": "TeamName",
    "fullAnswer": "The TeamName won the championship on [date]",
    "explanation": "Brief interesting fact about this event",
    "wrongAnswers": ["Wrong1", "Wrong2", "Wrong3"],
    "category": "Sports"
  }
]

Important: Return ONLY the JSON array, no other text.`;
}

// Gemini models with fallback chain (from user's Google AI Studio)
// gemini-3-pro-preview first, then gemini-2.5-pro, then gemini-2.0-flash (user has unlimited RPD for this)
const GEMINI_MODELS = ["gemini-3-pro-preview", "gemini-2.5-pro", "gemini-2.0-flash"] as const;

// News categories for Perplexity search
const NEWS_SEARCH_QUERIES = [
  "major world news headlines this week",
  "sports championship results this week",
  "entertainment celebrity news this week", 
  "technology announcements this week",
  "political news headlines this week",
];

// STEP 1: Fetch REAL news from Perplexity (grounded in actual events)
async function fetchRealNewsFromPerplexity(): Promise<string[]> {
  // Skip if Perplexity not configured
  if (!process.env.PERPLEXITY_API_KEY) {
    console.log("[CurrentEvents:Perplexity] API key not configured, skipping");
    return [];
  }
  
  console.log("[CurrentEvents:Perplexity] Fetching real news headlines...");
  
  try {
    // Pick 2 random categories to diversify
    const shuffledQueries = shuffleArray(NEWS_SEARCH_QUERIES);
    const selectedQueries = shuffledQueries.slice(0, 2);
    
    const allHeadlines: string[] = [];
    
    for (const query of selectedQueries) {
      try {
        const response = await perplexity.chat.completions.create({
          model: "sonar",
          messages: [
            {
              role: "system",
              content: "You are a news researcher. Return ONLY factual news headlines from the last 7 days. No speculation or future events. Format: one headline per line, include the date if known."
            },
            {
              role: "user", 
              content: `List 5 verified ${query}. Only include events that have ALREADY happened. Include specific dates, names, and outcomes.`
            }
          ],
        });
        
        const content = response.choices[0]?.message?.content || "";
        const lines = content.split('\n').filter(line => line.trim().length > 20);
        allHeadlines.push(...lines);
        
      } catch (error) {
        console.log(`[CurrentEvents:Perplexity] Query failed: ${query}`, error instanceof Error ? error.message : error);
      }
    }
    
    console.log(`[CurrentEvents:Perplexity] Retrieved ${allHeadlines.length} headlines`);
    return allHeadlines;
    
  } catch (error) {
    console.error("[CurrentEvents:Perplexity] Failed to fetch news:", error instanceof Error ? error.message : error);
    return [];
  }
}

// STEP 2: Generate questions from VERIFIED headlines using Gemini
async function generateQuestionsFromHeadlines(headlines: string[], count: number): Promise<Question[]> {
  if (headlines.length === 0) {
    throw new Error("No headlines to generate questions from");
  }
  
  const today = new Date();
  const todayStr = today.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  
  const prompt = `You are a trivia question creator. Create ${count} trivia questions based ONLY on the verified news headlines below.

TODAY'S DATE: ${todayStr}

VERIFIED NEWS HEADLINES (these are REAL events that happened):
${headlines.map((h, i) => `${i + 1}. ${h}`).join('\n')}

CRITICAL RULES:
1. ONLY create questions about events mentioned in the headlines above
2. DO NOT invent or assume any details not in the headlines
3. DO NOT create questions about events not listed above
4. Each answer should be 1-3 words (names, places, teams, etc.)
5. Include 3 plausible wrong answers that are clearly different from the correct answer

Return ONLY a valid JSON array:
[
  {
    "question": "Which team won [specific event from headlines]?",
    "correctAnswer": "TeamName",
    "fullAnswer": "The TeamName won [event details from headline]",
    "explanation": "Brief context about this real event",
    "wrongAnswers": ["Wrong1", "Wrong2", "Wrong3"]
  }
]`;

  // Try each Gemini model
  for (const model of GEMINI_MODELS) {
    try {
      console.log(`[CurrentEvents:Gemini] Creating questions from headlines with ${model}...`);
      
      const response = await gemini.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.1, // Very low - just reformatting verified facts
        },
      });
      
      const responseText = response.text || "";
      const parsed = parseQuestionsFromResponse(responseText, count);
      const questions = convertToQuestions(parsed, count);
      const finalQuestions = applyMCRatio(questions);
      
      console.log(`[CurrentEvents:Gemini] Created ${finalQuestions.length} questions from verified headlines`);
      return finalQuestions;
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.log(`[CurrentEvents:Gemini] ${model} failed: ${errorMessage}`);
      continue;
    }
  }
  
  throw new Error("All Gemini models failed to process headlines");
}

// PRIMARY: Perplexity retrieval + Gemini question generation (grounded approach)
async function generateWithGroundedApproach(count: number): Promise<Question[]> {
  console.log(`[CurrentEvents] Using grounded approach: Perplexity retrieval + Gemini generation`);
  
  // Step 1: Get real news from Perplexity
  const headlines = await fetchRealNewsFromPerplexity();
  
  if (headlines.length === 0) {
    throw new Error("No real news headlines retrieved");
  }
  
  // Step 2: Generate questions from verified headlines
  return generateQuestionsFromHeadlines(headlines, count);
}

// FALLBACK: Gemini auto-sources (may hallucinate - use as last resort before trivia-only)
async function generateWithGemini(count: number): Promise<Question[]> {
  console.log(`[CurrentEvents:Gemini] Generating ${count} questions (auto-sourcing - fallback)...`);
  console.log(`[CurrentEvents:Gemini] WARNING: This may produce hallucinated events`);
  
  const prompt = buildCurrentEventsPrompt(count);
  
  // Try each Gemini model in order until one works
  for (const model of GEMINI_MODELS) {
    try {
      console.log(`[CurrentEvents:Gemini] Trying model: ${model}`);
      
      const response = await gemini.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.2, // Low temperature to reduce hallucination
        },
      });
      
      const responseText = response.text || "";
      const parsed = parseQuestionsFromResponse(responseText, count);
      const questions = convertToQuestions(parsed, count);
      const finalQuestions = applyMCRatio(questions);
      
      // Log category distribution
      const categories = finalQuestions.reduce((acc, q) => {
        const cat = (q as any).category || "Unknown";
        acc[cat] = (acc[cat] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      console.log(`[CurrentEvents:Gemini] Generated ${finalQuestions.length} questions with ${model}:`, categories);
      
      return finalQuestions;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.log(`[CurrentEvents:Gemini] ${model} failed: ${errorMessage}`);
      
      // If rate limited (429), try next model
      if (errorMessage.includes("429") || errorMessage.includes("RESOURCE_EXHAUSTED") || errorMessage.includes("quota")) {
        console.log(`[CurrentEvents:Gemini] Rate limited on ${model}, trying fallback...`);
        continue;
      }
      
      // For other errors, also try next model
      continue;
    }
  }
  
  throw new Error("All Gemini models failed");
}

// FALLBACK 1: OpenAI generates current events
async function generateWithOpenAI(count: number): Promise<Question[]> {
  console.log(`[CurrentEvents:OpenAI] Generating ${count} questions (fallback)...`);
  
  const prompt = buildCurrentEventsPrompt(count);
  
  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2, // Low temperature to reduce hallucination
  });
  
  const responseText = response.choices[0]?.message?.content || "";
  const parsed = parseQuestionsFromResponse(responseText, count);
  const questions = convertToQuestions(parsed, count);
  const finalQuestions = applyMCRatio(questions);
  
  console.log(`[CurrentEvents:OpenAI] Generated ${finalQuestions.length} questions`);
  return finalQuestions;
}

// FALLBACK 2: Web scraping with Gemini (legacy approach)
async function generateWithWebScraping(count: number): Promise<Question[]> {
  console.log(`[CurrentEvents:Scrape] Generating ${count} questions via web scraping (last resort)...`);
  
  const subtopics = Object.keys(CURRENT_EVENTS_SUBTOPICS) as CurrentEventsSubtopic[];
  const shuffledSubtopics = shuffleArray(subtopics);
  
  for (const subtopic of shuffledSubtopics) {
    const url = CURRENT_EVENTS_SUBTOPICS[subtopic];
    
    try {
      const newsContent = await fetchNewsContent(url, subtopic);
      
      if (newsContent.headlines.length < 3 && newsContent.summaries.length < 3) {
        continue;
      }
      
      const today = new Date();
      const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      const todayStr = today.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const thirtyDaysAgoStr = thirtyDaysAgo.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const currentYear = today.getFullYear();
      
      const contentForAI = `
SOURCE: ${subtopic}
TODAY'S DATE: ${todayStr}
CURRENT YEAR: ${currentYear}
VALID DATE RANGE: ${thirtyDaysAgoStr} to ${todayStr}

HEADLINES:
${newsContent.headlines.map((h, i) => `${i + 1}. ${h}`).join('\n')}

ARTICLE CONTENT:
${newsContent.summaries.join('\n\n')}
      `.trim();
      
      const prompt = `Based on the following scraped news content, create ${count} trivia questions about events from the LAST 30 DAYS.

${contentForAI}

ANSWER QUALITY RULES:
- Use CANONICAL/OFFICIAL names only
- Wrong answers must be COMPLETELY DIFFERENT from correct answer
- All 4 options must be MUTUALLY EXCLUSIVE
- ALWAYS include the year when mentioning dates (e.g., "December 2024" NOT just "December")

Return ONLY a valid JSON array:
[{"question": "...", "correctAnswer": "...", "fullAnswer": "...", "explanation": "...", "wrongAnswers": ["...", "...", "..."]}]`;

      // Try each Gemini model in order
      for (const model of GEMINI_MODELS) {
        try {
          console.log(`[CurrentEvents:Scrape] Trying ${model} for ${subtopic}...`);
          
          const response = await gemini.models.generateContent({
            model,
            contents: prompt,
            config: {
              temperature: 0.2, // Low temperature to reduce hallucination
            },
          });
          
          const responseText = response.text || "";
          const parsed = parseQuestionsFromResponse(responseText, count);
          const questions = convertToQuestions(parsed, count);
          const finalQuestions = applyMCRatio(questions);
          
          if (finalQuestions.length > 0) {
            console.log(`[CurrentEvents:Scrape] Generated ${finalQuestions.length} questions from ${subtopic} with ${model}`);
            return finalQuestions;
          }
        } catch (modelError) {
          const errorMessage = modelError instanceof Error ? modelError.message : String(modelError);
          console.log(`[CurrentEvents:Scrape] ${model} failed for ${subtopic}: ${errorMessage}`);
          
          // If rate limited, try next model
          if (errorMessage.includes("429") || errorMessage.includes("RESOURCE_EXHAUSTED") || errorMessage.includes("quota")) {
            continue;
          }
          break; // Other errors, try next subtopic
        }
      }
    } catch (error) {
      console.error(`[CurrentEvents:Scrape] Failed for ${subtopic}:`, error instanceof Error ? error.message : error);
    }
  }
  
  throw new Error("Web scraping fallback failed for all sources");
}

// Fetch news content via web scraping (for fallback)
async function fetchNewsContent(url: string, subtopic: CurrentEventsSubtopic): Promise<{
  headlines: string[];
  summaries: string[];
  source: string;
}> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.5',
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const html = await response.text();
  const headlines: string[] = [];
  const summaries: string[] = [];
  
  const h1Matches = html.match(/<h1[^>]*>([^<]+)<\/h1>/gi) || [];
  const h2Matches = html.match(/<h2[^>]*>([^<]+)<\/h2>/gi) || [];
  const h3Matches = html.match(/<h3[^>]*>([^<]+)<\/h3>/gi) || [];
  const linkTextMatches = html.match(/<a[^>]*>([^<]{20,150})<\/a>/gi) || [];
  
  for (const match of [...h1Matches, ...h2Matches, ...h3Matches]) {
    const text = match.replace(/<[^>]+>/g, '').trim();
    if (text.length > 15 && text.length < 200) {
      headlines.push(decodeHTMLEntities(text));
    }
  }
  
  for (const match of linkTextMatches) {
    const text = match.replace(/<[^>]+>/g, '').trim();
    if (text.length > 30 && text.length < 150 && !text.includes('Sign') && !text.includes('Subscribe')) {
      summaries.push(decodeHTMLEntities(text));
    }
  }
  
  return {
    headlines: Array.from(new Set(headlines)).slice(0, 20),
    summaries: Array.from(new Set(summaries)).slice(0, 15),
    source: subtopic,
  };
}

function decodeHTMLEntities(text: string): string {
  const entities: Record<string, string> = {
    '&quot;': '"', '&#039;': "'", '&amp;': '&', '&lt;': '<', '&gt;': '>',
    '&rsquo;': "'", '&lsquo;': "'", '&ldquo;': '"', '&rdquo;': '"',
    '&hellip;': '...', '&ndash;': '–', '&mdash;': '—', '&nbsp;': ' ',
  };
  
  let decoded = text;
  for (const [entity, char] of Object.entries(entities)) {
    decoded = decoded.replace(new RegExp(entity, 'g'), char);
  }
  decoded = decoded.replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num)));
  return decoded;
}

// Main entry point with fallback chain
export async function fetchCurrentEventsQuestions(count: number = 5): Promise<{
  questions: Question[];
  source: string;
}> {
  // PRIMARY: Grounded approach - Perplexity retrieval + Gemini generation (NO HALLUCINATIONS)
  try {
    console.log("[CurrentEvents] Trying grounded approach (Perplexity + Gemini)...");
    const questions = await generateWithGroundedApproach(count);
    if (questions.length > 0) {
      return { questions, source: "perplexity-grounded" };
    }
  } catch (error) {
    console.error("[CurrentEvents] Grounded approach failed:", error instanceof Error ? error.message : error);
  }
  
  // FALLBACK 1: Web scraping with Gemini (somewhat grounded)
  try {
    console.log("[CurrentEvents] Trying web scraping fallback...");
    const questions = await generateWithWebScraping(count);
    if (questions.length > 0) {
      return { questions, source: "scrape-fallback" };
    }
  } catch (error) {
    console.error("[CurrentEvents] Web scraping fallback failed:", error instanceof Error ? error.message : error);
  }
  
  // FINAL FALLBACK: Skip current events entirely - use trivia only
  // This is better than hallucinated "current events"
  console.log("[CurrentEvents] All grounded sources failed - returning empty (trivia-only mode)");
  return { questions: [], source: "trivia-only" };
}

// Legacy exports for compatibility
export function selectRandomSubtopic(): { subtopic: CurrentEventsSubtopic; url: string } {
  const subtopics = Object.keys(CURRENT_EVENTS_SUBTOPICS) as CurrentEventsSubtopic[];
  const randomIndex = Math.floor(Math.random() * subtopics.length);
  const subtopic = subtopics[randomIndex];
  return { subtopic, url: CURRENT_EVENTS_SUBTOPICS[subtopic] };
}

export function clearUsedQuestions(): void {
  sharedQuestionHistory.clear();
  console.log("[CurrentEvents] Cleared shared question history");
}

export function markQuestionsUsed(questions: Question[]): void {
  const hashes = questions.map(q => generateQuestionHash(q.question, q.correctAnswer));
  sharedQuestionHistory.markUsed(hashes);
  console.log(`[CurrentEvents] Marked ${questions.length} questions as used in shared history`);
}

// Direct generation for orchestrator - uses grounded approach first
export async function generateCurrentEventsWithGemini(count: number): Promise<Question[]> {
  // Try grounded approach first (Perplexity + Gemini)
  try {
    const questions = await generateWithGroundedApproach(count);
    if (questions.length > 0) {
      return questions;
    }
  } catch (error) {
    console.log("[CurrentEvents] Grounded approach failed, trying web scraping...");
  }
  
  // Fallback to web scraping
  try {
    const questions = await generateWithWebScraping(count);
    if (questions.length > 0) {
      return questions;
    }
  } catch (error) {
    console.log("[CurrentEvents] Web scraping also failed");
  }
  
  // Return empty - let orchestrator handle with trivia-only
  return [];
}
