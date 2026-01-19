import "./env";
import OpenAI from "openai";
import type { Question } from "@shared/schema";
import { randomUUID } from "crypto";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

interface ScrapedContent {
  title: string;
  text: string;
  url: string;
}

export async function scrapeWebsite(url: string): Promise<ScrapedContent> {
  console.log(`[ScrapeService] Fetching content from: ${url}`);
  
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const html = await response.text();
    
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : 'Unknown';
    
    let text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
      .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

    text = text.slice(0, 15000);
    
    console.log(`[ScrapeService] Extracted ${text.length} characters from ${url}`);
    
    return { title, text, url };
  } catch (error) {
    console.error(`[ScrapeService] Error scraping ${url}:`, error);
    throw new Error(`Failed to scrape website: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function generateQuestionsFromContent(
  content: ScrapedContent,
  companyName?: string
): Promise<Question[]> {
  console.log(`[ScrapeService] Generating questions from scraped content...`);
  
  // Generate a random seed to encourage variety in questions
  const randomSeed = Math.random().toString(36).substring(2, 8);
  const questionStyles = [
    "Focus on numbers, statistics, and data",
    "Focus on names of people, products, or services",
    "Focus on dates, years, and timelines",
    "Focus on locations and places mentioned",
    "Focus on unique features and differentiators",
  ];
  const selectedStyle = questionStyles[Math.floor(Math.random() * questionStyles.length)];
  
  const prompt = `You are a creative trivia question generator. Based on the following website content from ${companyName || content.title}, create exactly 5 UNIQUE trivia questions.

IMPORTANT: Generate FRESH, DIFFERENT questions each time. ${selectedStyle}. Session ID: ${randomSeed}

Website URL: ${content.url}
Website Title: ${content.title}
${companyName ? `Company/Organization: ${companyName}` : ''}

Website Content:
${content.text.slice(0, 8000)}

Generate 5 trivia questions about this company/website. Each question should:
1. Be about specific facts mentioned on the website (products, services, history, team, mission, etc.)
2. Have a single-word or very short answer (1-3 words max)
3. Be interesting and engaging
4. Have a definitively correct answer based on the content

Return ONLY a valid JSON array with exactly 5 objects in this format:
[
  {
    "question": "What is [Company]'s main product?",
    "correctAnswer": "Answer",
    "fullAnswer": "Full Answer if needed"
  }
]

Important: Return ONLY the JSON array, no other text.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.95, // High temperature for varied questions each game
      max_tokens: 1500,
    });

    const responseText = response.choices[0]?.message?.content || "";
    
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error("No JSON array found in response");
    }
    
    const parsed = JSON.parse(jsonMatch[0]);
    
    if (!Array.isArray(parsed) || parsed.length !== 5) {
      throw new Error("Invalid response format - expected array of 5 questions");
    }

    const questions: Question[] = parsed.map((q: any, index: number) => ({
      id: randomUUID(),
      question: q.question,
      correctAnswer: q.correctAnswer,
      fullAnswer: q.fullAnswer || q.correctAnswer,
    }));

    console.log(`[ScrapeService] Generated ${questions.length} questions successfully`);
    return questions;
  } catch (error) {
    console.error("[ScrapeService] Error generating questions:", error);
    throw new Error(`Failed to generate questions: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function scrapeAndGenerateQuestions(
  url: string,
  companyName?: string
): Promise<Question[]> {
  const content = await scrapeWebsite(url);
  return generateQuestionsFromContent(content, companyName);
}
