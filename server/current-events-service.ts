import { GoogleGenAI } from "@google/genai";
import type { Question, CurrentEventsSubtopic, QuestionType } from "@shared/schema";
import { CURRENT_EVENTS_SUBTOPICS } from "@shared/schema";
import { randomUUID } from "crypto";
import { sharedQuestionHistory, generateQuestionHash } from "./trivia-providers";

const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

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

// Normalize answer text for comparison (handles alternate names, nicknames)
function normalizeAnswer(text: string): string {
  return text.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Check if two answers are potentially the same thing (alternate names)
function answersOverlap(a: string, b: string): boolean {
  const normA = normalizeAnswer(a);
  const normB = normalizeAnswer(b);
  
  // Exact match after normalization
  if (normA === normB) return true;
  
  // One contains the other (e.g., "Avatar 3" contains "Avatar")
  if (normA.includes(normB) || normB.includes(normA)) return true;
  
  // Check for common patterns like "X: Subtitle" vs "X Subtitle" vs "X 2"
  const wordsA = normA.split(' ');
  const wordsB = normB.split(' ');
  
  // If first word matches and one has a number, likely same entity
  if (wordsA[0] === wordsB[0] && wordsA.length > 1 && wordsB.length > 1) {
    const hasNumberA = wordsA.some(w => /^\d+$/.test(w));
    const hasNumberB = wordsB.some(w => /^\d+$/.test(w));
    if (hasNumberA || hasNumberB) return true;
  }
  
  return false;
}

// Validate and clean wrong answers to remove overlaps with correct answer
function validateWrongAnswers(correctAnswer: string, wrongAnswers: string[]): string[] {
  const validWrong: string[] = [];
  
  for (const wrong of wrongAnswers) {
    if (!answersOverlap(correctAnswer, wrong)) {
      // Also check against already-added wrong answers
      const overlapsWithExisting = validWrong.some(existing => answersOverlap(existing, wrong));
      if (!overlapsWithExisting) {
        validWrong.push(wrong);
      }
    }
  }
  
  return validWrong;
}

export function selectRandomSubtopic(): { subtopic: CurrentEventsSubtopic; url: string } {
  const subtopics = Object.keys(CURRENT_EVENTS_SUBTOPICS) as CurrentEventsSubtopic[];
  const randomIndex = Math.floor(Math.random() * subtopics.length);
  const subtopic = subtopics[randomIndex];
  const url = CURRENT_EVENTS_SUBTOPICS[subtopic];
  
  console.log(`[CurrentEvents] Selected subtopic: ${subtopic} -> ${url}`);
  return { subtopic, url };
}

interface NewsContent {
  headlines: string[];
  summaries: string[];
  source: string;
}

async function fetchNewsContent(url: string, subtopic: CurrentEventsSubtopic): Promise<NewsContent> {
  console.log(`[CurrentEvents] Fetching news from: ${url}`);
  
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Cache-Control': 'no-cache',
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const html = await response.text();
    
    const headlines: string[] = [];
    const summaries: string[] = [];
    
    const h1Matches = html.match(/<h1[^>]*>([^<]+)<\/h1>/gi) || [];
    const h2Matches = html.match(/<h2[^>]*>([^<]+)<\/h2>/gi) || [];
    const h3Matches = html.match(/<h3[^>]*>([^<]+)<\/h3>/gi) || [];
    const linkTextMatches = html.match(/<a[^>]*>([^<]{20,150})<\/a>/gi) || [];
    
    const allHeadingMatches = [...h1Matches, ...h2Matches, ...h3Matches];
    
    for (const match of allHeadingMatches) {
      const text = match.replace(/<[^>]+>/g, '').trim();
      if (text.length > 15 && text.length < 200 && !text.includes('undefined')) {
        headlines.push(decodeHTMLEntities(text));
      }
    }
    
    for (const match of linkTextMatches) {
      const text = match.replace(/<[^>]+>/g, '').trim();
      if (text.length > 30 && text.length < 150 && 
          !text.includes('Sign') && !text.includes('Subscribe') && 
          !text.includes('Cookie') && !text.includes('undefined')) {
        summaries.push(decodeHTMLEntities(text));
      }
    }
    
    const articleMatches = html.match(/<article[^>]*>([\s\S]*?)<\/article>/gi) || [];
    for (const article of articleMatches.slice(0, 10)) {
      const text = article
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      
      if (text.length > 50) {
        summaries.push(decodeHTMLEntities(text.slice(0, 500)));
      }
    }
    
    console.log(`[CurrentEvents] Found ${headlines.length} headlines and ${summaries.length} summaries`);
    
    return {
      headlines: Array.from(new Set(headlines)).slice(0, 20),
      summaries: Array.from(new Set(summaries)).slice(0, 15),
      source: subtopic,
    };
  } catch (error) {
    console.error(`[CurrentEvents] Error fetching ${url}:`, error);
    throw error;
  }
}

function decodeHTMLEntities(text: string): string {
  const entities: Record<string, string> = {
    '&quot;': '"',
    '&#039;': "'",
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&rsquo;': "'",
    '&lsquo;': "'",
    '&ldquo;': '"',
    '&rdquo;': '"',
    '&hellip;': '...',
    '&ndash;': '–',
    '&mdash;': '—',
    '&nbsp;': ' ',
  };
  
  let decoded = text;
  for (const [entity, char] of Object.entries(entities)) {
    decoded = decoded.replace(new RegExp(entity, 'g'), char);
  }
  
  decoded = decoded.replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num)));
  decoded = decoded.replace(/&#x([0-9A-Fa-f]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  
  return decoded;
}

export async function generateCurrentEventsQuestions(
  subtopic: CurrentEventsSubtopic,
  url: string,
  count: number = 5
): Promise<Question[]> {
  console.log(`[CurrentEvents] Generating ${count} questions for ${subtopic}...`);
  
  const newsContent = await fetchNewsContent(url, subtopic);
  
  if (newsContent.headlines.length < 3 && newsContent.summaries.length < 3) {
    console.warn(`[CurrentEvents] Limited content found, using fallback approach`);
  }
  
  const today = new Date();
  const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
  const todayStr = today.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const sevenDaysAgoStr = sevenDaysAgo.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  
  const contentForAI = `
SOURCE: ${subtopic}
TODAY'S DATE: ${todayStr}
VALID DATE RANGE: ${sevenDaysAgoStr} to ${todayStr}

HEADLINES:
${newsContent.headlines.map((h, i) => `${i + 1}. ${h}`).join('\n')}

ARTICLE CONTENT:
${newsContent.summaries.join('\n\n')}
  `.trim();
  
  const randomSeed = Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
  
  const categoryContext = {
    "Current News": "world news, politics, breaking stories, major events",
    "Current Politics": "political news, government, elections, policy, lawmakers",
    "Current Tech": "technology news, gadgets, startups, AI, software, cybersecurity",
    "Current Sports": "sports scores, games, athletes, teams, tournaments",
    "Current Entertainment": "celebrities, movies, TV shows, music, entertainment news",
  }[subtopic];
  
  const prompt = `You are a current events trivia expert. Based on the following ${subtopic.toLowerCase()} content, create exactly ${count} UNIQUE, ACCURATE trivia questions.

CRITICAL DATE REQUIREMENTS:
- Today's date is ${todayStr}
- Questions MUST be about events that occurred between ${sevenDaysAgoStr} and ${todayStr} (last 7 days ONLY)
- DO NOT create questions about events older than 7 days
- All questions must be verifiable from the scraped content provided below

CRITICAL ACCURACY REQUIREMENTS:
1. Answers MUST be factually accurate based on the content provided
2. Each answer should be 1-3 words maximum (names, numbers, teams, etc.)
3. Questions should cover ${categoryContext}
4. DO NOT make up facts - only use information from the provided content
5. Each question must be clearly answerable from the content
6. Include 3 plausible but WRONG answers for multiple choice questions

ANSWER QUALITY RULES (VERY IMPORTANT):
- Use CANONICAL/OFFICIAL names only (e.g., "Avatar: Fire and Ash" NOT "Avatar 3")
- Wrong answers must be COMPLETELY DIFFERENT from the correct answer (no alternate names, nicknames, or abbreviations of the same thing)
- All 4 answer options must be MUTUALLY EXCLUSIVE - none should refer to the same entity
- For movies: use the full official title (e.g., "Avatar: Fire and Ash" not "Avatar 3" or "Avatar sequel")
- For people: use "Last Name" only (e.g., "Trump" not "Donald Trump" or "President Trump")
- For teams: use the common team name (e.g., "Lakers" not "LA Lakers" or "Los Angeles Lakers")
- NEVER include two options that could both be correct (like "Avatar 3" AND "Avatar: Fire and Ash")

Session ID: ${randomSeed}

${contentForAI}

Generate ${count} trivia questions. Each should:
- Be specific about a recent event from the LAST 7 DAYS mentioned in the content
- Have a definitively correct short answer (1-3 words)
- Be interesting and engaging for quiz players
- Not repeat topics between questions

Return ONLY a valid JSON array with exactly ${count} objects:
[
  {
    "question": "Which team won [specific game/event]?",
    "correctAnswer": "TeamName",
    "fullAnswer": "The TeamName won the championship",
    "explanation": "Brief interesting fact about this event",
    "wrongAnswers": ["Wrong1", "Wrong2", "Wrong3"]
  }
]

Important: Return ONLY the JSON array, no other text.`;

  try {
    const response = await gemini.models.generateContent({
      model: "gemini-3-pro-preview",
      contents: prompt,
    });

    const responseText = response.text || "";
    
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error("No JSON array found in response");
    }
    
    const parsed = JSON.parse(jsonMatch[0]);
    
    if (!Array.isArray(parsed) || parsed.length < count) {
      throw new Error(`Invalid response format - expected array of ${count} questions, got ${parsed.length}`);
    }

    // Generate all questions with choices first (filter out used ones)
    const rawQuestions: Question[] = [];
    for (const q of parsed.slice(0, count)) {
      if (!isQuestionUsed(q.question, q.correctAnswer)) {
        const rawWrongAnswers = q.wrongAnswers || [];
        // Validate wrong answers to remove any that overlap with correct answer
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
    }
    
    if (rawQuestions.length < count) {
      console.warn(`[CurrentEvents] Only ${rawQuestions.length} unique questions generated (target: ${count})`);
    }

    // Final pass: Guarantee 75% multiple choice (rounded up)
    const targetMC = Math.ceil(count * 0.75);
    let mcCount = 0;
    const questions: Question[] = rawQuestions.map((q) => {
      if (mcCount < targetMC && q.choices && q.choices.length >= 4) {
        mcCount++;
        return { ...q, type: "multiple_choice" as QuestionType };
      } else {
        const { choices, ...rest } = q;
        return { ...rest, type: "text" as QuestionType };
      }
    });

    if (mcCount < targetMC) {
      console.warn(`[CurrentEvents] WARNING: Only ${mcCount} multiple choice questions available (target: ${targetMC}). Some questions lacked valid wrong answers.`);
    }

    console.log(`[CurrentEvents] Generated ${questions.length} questions for ${subtopic} (${mcCount} MC, ${questions.length - mcCount} text)`);
    return questions;
  } catch (error) {
    console.error("[CurrentEvents] Error generating questions:", error);
    throw new Error(`Failed to generate current events questions: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function fetchCurrentEventsQuestions(count: number = 5): Promise<{
  questions: Question[];
  subtopic: CurrentEventsSubtopic;
}> {
  // Try all subtopics in random order until one succeeds
  const subtopics = Object.keys(CURRENT_EVENTS_SUBTOPICS) as CurrentEventsSubtopic[];
  const shuffledSubtopics = shuffleArray(subtopics);
  
  for (const subtopic of shuffledSubtopics) {
    const url = CURRENT_EVENTS_SUBTOPICS[subtopic];
    console.log(`[CurrentEvents] Attempting subtopic: ${subtopic} -> ${url}`);
    
    try {
      const questions = await generateCurrentEventsQuestions(subtopic, url, count);
      if (questions.length > 0) {
        return { questions, subtopic };
      }
      console.log(`[CurrentEvents] No questions from ${subtopic}, trying next...`);
    } catch (error) {
      console.error(`[CurrentEvents] Failed for ${subtopic}:`, error instanceof Error ? error.message : error);
      console.log(`[CurrentEvents] Trying next subtopic...`);
    }
  }
  
  throw new Error("All current events sources failed to generate questions");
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
