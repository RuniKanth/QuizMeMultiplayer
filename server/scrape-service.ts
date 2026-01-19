import "./env";
import OpenAI from "openai";
import type { Question, QuestionType } from "@shared/schema";
import { randomUUID } from "crypto";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Shuffle array using Fisher-Yates algorithm
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

interface ScrapedContent {
  title: string;
  text: string;
  url: string;
}

interface ScrapedPage {
  url: string;
  title: string;
  text: string;
  section: string;
}

const RELEVANT_SECTIONS = [
  { keywords: ["about", "who-we-are", "our-story", "company", "mission"], name: "About" },
  { keywords: ["product", "service", "solution", "offering", "what-we-do"], name: "Products/Services" },
  { keywords: ["team", "people", "leadership", "staff", "our-team"], name: "Team" },
  { keywords: ["news", "press", "blog", "article", "update", "announcement"], name: "News" },
  { keywords: ["history", "timeline", "milestone", "heritage"], name: "History" },
  { keywords: ["contact", "location", "office", "reach-us"], name: "Contact" },
  { keywords: ["career", "job", "work-with-us", "employment", "hiring"], name: "Careers" },
  { keywords: ["community", "giving", "social", "responsibility", "impact"], name: "Community" },
  { keywords: ["faq", "help", "support", "question"], name: "FAQ" },
];

const FALLBACK_PATHS = [
  "/about",
  "/about-us",
  "/company",
  "/products",
  "/services",
  "/team",
  "/our-team",
  "/news",
  "/blog",
  "/contact",
  "/history",
  "/careers",
  "/community",
  "/values",
  "/mission",
  "/leadership",
  "/press",
  "/investors",
  "/partners",
  "/solutions",
  "/features",
];

// Question deduplication - track used questions across games
const usedQuestionHashes = new Set<string>();
const MAX_USED_QUESTIONS = 500;

function hashQuestion(question: string): string {
  // Simple hash to detect duplicate questions
  return question.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 50);
}

export function clearUsedQuestions(): void {
  usedQuestionHashes.clear();
  console.log("[ScrapeService] Cleared used questions cache");
}

function addUsedQuestion(question: string): void {
  const hash = hashQuestion(question);
  usedQuestionHashes.add(hash);
  
  // Limit cache size to prevent memory issues - trim until under limit
  while (usedQuestionHashes.size > MAX_USED_QUESTIONS) {
    const firstHash = usedQuestionHashes.values().next().value;
    if (firstHash) usedQuestionHashes.delete(firstHash);
    else break;
  }
}

function isQuestionUsed(question: string): boolean {
  return usedQuestionHashes.has(hashQuestion(question));
}

function extractBaseUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return url;
  }
}

function normalizeUrl(href: string, baseUrl: string): string | null {
  try {
    if (href.startsWith("http://") || href.startsWith("https://")) {
      const hrefUrl = new URL(href);
      const baseUrlObj = new URL(baseUrl);
      if (hrefUrl.host === baseUrlObj.host) {
        return href;
      }
      return null;
    }
    
    if (href.startsWith("/")) {
      return `${extractBaseUrl(baseUrl)}${href}`;
    }
    
    if (href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) {
      return null;
    }
    
    return `${extractBaseUrl(baseUrl)}/${href}`;
  } catch {
    return null;
  }
}

function categorizeLink(href: string): string | null {
  const lowerHref = href.toLowerCase();
  
  for (const section of RELEVANT_SECTIONS) {
    for (const keyword of section.keywords) {
      if (lowerHref.includes(keyword)) {
        return section.name;
      }
    }
  }
  
  return null;
}

function extractNavigationLinks(html: string, baseUrl: string): Map<string, string> {
  const foundLinks = new Map<string, string>();
  
  const navMatches = html.match(/<nav[^>]*>[\s\S]*?<\/nav>/gi) || [];
  const headerMatches = html.match(/<header[^>]*>[\s\S]*?<\/header>/gi) || [];
  const menuMatches = html.match(/<ul[^>]*class="[^"]*menu[^"]*"[^>]*>[\s\S]*?<\/ul>/gi) || [];
  
  const navigationHtml = [...navMatches, ...headerMatches, ...menuMatches].join(" ");
  
  const linkRegex = /<a[^>]*href=["']([^"']+)["'][^>]*>([^<]*(?:<[^>]*>[^<]*)*)<\/a>/gi;
  let match;
  
  const htmlToSearch = navigationHtml || html;
  
  while ((match = linkRegex.exec(htmlToSearch)) !== null) {
    const href = match[1];
    const normalizedUrl = normalizeUrl(href, baseUrl);
    
    if (normalizedUrl) {
      const section = categorizeLink(normalizedUrl);
      if (section && !foundLinks.has(section)) {
        foundLinks.set(section, normalizedUrl);
      }
    }
  }
  
  console.log(`[ScrapeService] Found ${foundLinks.size} navigation links:`, Array.from(foundLinks.entries()));
  
  return foundLinks;
}

async function fetchPage(url: string): Promise<{ html: string; title: string; text: string } | null> {
  try {
    console.log(`[ScrapeService] Fetching: ${url}`);
    
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.log(`[ScrapeService] Failed to fetch ${url}: HTTP ${response.status}`);
      return null;
    }

    const html = await response.text();
    
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : 'Unknown';
    
    let text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

    return { html, title, text };
  } catch (error) {
    console.log(`[ScrapeService] Error fetching ${url}:`, error instanceof Error ? error.message : 'Unknown error');
    return null;
  }
}

async function tryFallbackPaths(baseUrl: string, existingUrls: Set<string>): Promise<ScrapedPage[]> {
  console.log(`[ScrapeService] Trying fallback paths...`);
  
  const pages: ScrapedPage[] = [];
  const maxFallbackPages = 6;
  
  for (const path of FALLBACK_PATHS) {
    if (pages.length >= maxFallbackPages) break;
    
    const url = `${baseUrl}${path}`;
    if (existingUrls.has(url)) continue;
    
    const page = await fetchPage(url);
    if (page && page.text.length > 200) {
      const section = categorizeLink(path) || "Additional";
      pages.push({
        url,
        title: page.title,
        text: page.text.slice(0, 5000),
        section,
      });
      existingUrls.add(url);
      console.log(`[ScrapeService] Fallback found: ${path} (${page.text.length} chars)`);
    }
  }
  
  return pages;
}

export async function scrapeWebsiteMultiPage(url: string): Promise<ScrapedPage[]> {
  console.log(`[ScrapeService] Starting multi-page scrape for: ${url}`);
  
  const baseUrl = extractBaseUrl(url);
  const pages: ScrapedPage[] = [];
  const scrapedUrls = new Set<string>();
  
  const homepage = await fetchPage(url);
  if (!homepage) {
    throw new Error(`Failed to fetch homepage: ${url}`);
  }
  
  pages.push({
    url,
    title: homepage.title,
    text: homepage.text.slice(0, 8000),
    section: "Homepage",
  });
  scrapedUrls.add(url);
  
  const navLinks = extractNavigationLinks(homepage.html, baseUrl);
  
  const maxAdditionalPages = 8;
  let additionalCount = 0;
  
  for (const [section, linkUrl] of Array.from(navLinks.entries())) {
    if (additionalCount >= maxAdditionalPages) break;
    if (scrapedUrls.has(linkUrl)) continue;
    
    const page = await fetchPage(linkUrl);
    if (page && page.text.length > 200) {
      pages.push({
        url: linkUrl,
        title: page.title,
        text: page.text.slice(0, 5000),
        section,
      });
      scrapedUrls.add(linkUrl);
      additionalCount++;
      console.log(`[ScrapeService] Scraped ${section}: ${linkUrl} (${page.text.length} chars)`);
    }
  }
  
  if (additionalCount < 2) {
    console.log(`[ScrapeService] Only found ${additionalCount} pages from nav, trying fallback paths...`);
    const fallbackPages = await tryFallbackPaths(baseUrl, scrapedUrls);
    pages.push(...fallbackPages);
  }
  
  console.log(`[ScrapeService] Total pages scraped: ${pages.length}`);
  pages.forEach(p => console.log(`  - ${p.section}: ${p.url}`));
  
  return pages;
}

export async function testScrapeAccess(url: string): Promise<{ allowed: boolean; status?: number; reason?: string }> {
  try {
    console.log(`[ScrapeService] Testing access to: ${url}`);
    
    // Use GET request to mirror actual scraping behavior (HEAD is often blocked)
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (response.ok) {
      // Verify we got HTML content (not a redirect to login, captcha, etc.)
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
        console.log(`[ScrapeService] Access allowed for: ${url} (HTTP ${response.status})`);
        return { allowed: true, status: response.status };
      }
      console.log(`[ScrapeService] Non-HTML content for: ${url} (${contentType})`);
      return { allowed: false, status: response.status, reason: "Website returned non-HTML content" };
    }

    console.log(`[ScrapeService] Access blocked for: ${url} (HTTP ${response.status})`);
    return { 
      allowed: false, 
      status: response.status,
      reason: response.status === 403 
        ? "Website blocks automated requests (403 Forbidden)" 
        : response.status === 401 
          ? "Website requires authentication (401 Unauthorized)"
          : response.status === 404
            ? "Page not found (404)"
            : response.status === 429
              ? "Too many requests - try again later (429)"
              : response.status >= 500
                ? "Website server error - try again later"
                : `HTTP error ${response.status}`
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.log(`[ScrapeService] Timeout checking: ${url}`);
      return { allowed: false, reason: "Request timed out - website may be slow or blocking requests" };
    }
    console.log(`[ScrapeService] Error checking ${url}:`, error);
    return { allowed: false, reason: error instanceof Error ? error.message : "Unknown error" };
  }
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

export async function generateQuestionsFromMultiplePages(
  pages: ScrapedPage[],
  companyName?: string,
  count: number = 5
): Promise<Question[]> {
  // Request extra questions to filter out duplicates
  const requestCount = Math.min(count + 5, 20);
  console.log(`[ScrapeService] Generating ${requestCount} questions (need ${count}) from ${pages.length} pages...`);
  
  const combinedContent = pages.map(p => 
    `=== ${p.section} (${p.title}) ===\n${p.text}`
  ).join("\n\n");
  
  const totalChars = combinedContent.length;
  console.log(`[ScrapeService] Combined content: ${totalChars} characters`);
  
  const randomSeed = Math.random().toString(36).substring(2, 8);
  const timestamp = Date.now();
  const questionStyles = [
    "Focus on numbers, statistics, and data",
    "Focus on names of people, products, or services",
    "Focus on dates, years, and timelines",
    "Focus on locations and places mentioned",
    "Focus on unique features and differentiators",
    "Focus on company values and culture",
    "Focus on achievements and milestones",
    "Focus on partnerships and collaborations",
  ];
  // Pick 2 random styles for more variety
  const shuffledStyles = questionStyles.sort(() => Math.random() - 0.5);
  const selectedStyles = shuffledStyles.slice(0, 2).join(" AND ");
  
  const sectionsSummary = pages.map(p => p.section).join(", ");
  
  const prompt = `You are a creative trivia question generator. Based on the following website content from ${companyName || pages[0]?.title || "this website"}, create exactly ${requestCount} UNIQUE trivia questions.

CRITICAL: Generate COMPLETELY DIFFERENT questions each time. ${selectedStyles}. 
Randomization seed: ${randomSeed}-${timestamp}

Website sections scraped: ${sectionsSummary}
${companyName ? `Company/Organization: ${companyName}` : ''}

Website Content:
${combinedContent.slice(0, 14000)}

Generate ${requestCount} trivia questions about this company/website. Each question MUST:
1. Be about specific facts mentioned on the website (products, services, history, team, mission, values, locations, achievements, etc.)
2. Draw from DIFFERENT sections of the content - ensure variety across About, Products, Team, News, etc.
3. Have a single-word or very short answer (1-3 words max)
4. Be interesting, engaging, and non-obvious
5. Have a definitively correct answer based on the content
6. Include 3 plausible but WRONG answers for multiple choice questions
7. AVOID generic questions like "What does [Company] do?" - be specific!

Return ONLY a valid JSON array with exactly ${requestCount} objects in this format:
[
  {
    "question": "What is [Company]'s main product?",
    "correctAnswer": "Answer",
    "fullAnswer": "Full Answer if needed",
    "wrongAnswers": ["Wrong1", "Wrong2", "Wrong3"],
    "sourceSection": "Which section this came from"
  }
]

Important: Return ONLY the JSON array, no other text.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.95,
      max_tokens: 2500,
    });

    const responseText = response.choices[0]?.message?.content || "";
    
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error("No JSON array found in response");
    }
    
    const parsed = JSON.parse(jsonMatch[0]);
    
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error(`Invalid response format - expected array of questions`);
    }

    // Filter out duplicate questions that were used in previous games
    const uniqueParsed = parsed.filter((q: any) => !isQuestionUsed(q.question));
    const duplicateCount = parsed.length - uniqueParsed.length;
    console.log(`[ScrapeService] Filtered ${duplicateCount} duplicate questions, ${uniqueParsed.length} unique remaining`);
    
    // If we don't have enough unique questions, backfill with "least recently used" duplicates
    let questionsToUse = uniqueParsed;
    if (uniqueParsed.length < count) {
      console.warn(`[ScrapeService] Not enough unique questions (${uniqueParsed.length}/${count}), backfilling with duplicates`);
      const duplicates = parsed.filter((q: any) => isQuestionUsed(q.question));
      const needed = count - uniqueParsed.length;
      questionsToUse = [...uniqueParsed, ...duplicates.slice(0, needed)];
    }

    // Generate all questions with choices first
    const rawQuestions: Question[] = questionsToUse.slice(0, count).map((q: any) => {
      const wrongAnswers = q.wrongAnswers || [];
      const allChoices = wrongAnswers.length >= 3 
        ? shuffleArray([q.correctAnswer, ...wrongAnswers.slice(0, 3)])
        : undefined;
      
      // Mark question as used
      addUsedQuestion(q.question);
      
      return {
        id: randomUUID(),
        question: q.question,
        correctAnswer: q.correctAnswer,
        fullAnswer: q.fullAnswer || q.correctAnswer,
        type: "text" as QuestionType,
        choices: allChoices,
      };
    });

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
      console.warn(`[ScrapeService] WARNING: Only ${mcCount} multiple choice questions available (target: ${targetMC}). Some questions lacked valid wrong answers.`);
    }

    console.log(`[ScrapeService] Generated ${questions.length} unique questions from multi-page content (${mcCount} MC, ${questions.length - mcCount} text)`);
    return questions;
  } catch (error) {
    console.error("[ScrapeService] Error generating questions:", error);
    throw new Error(`Failed to generate questions: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function generateQuestionsFromContent(
  content: ScrapedContent,
  companyName?: string,
  count: number = 5
): Promise<Question[]> {
  console.log(`[ScrapeService] Generating ${count} questions from scraped content...`);
  
  const randomSeed = Math.random().toString(36).substring(2, 8);
  const questionStyles = [
    "Focus on numbers, statistics, and data",
    "Focus on names of people, products, or services",
    "Focus on dates, years, and timelines",
    "Focus on locations and places mentioned",
    "Focus on unique features and differentiators",
  ];
  const selectedStyle = questionStyles[Math.floor(Math.random() * questionStyles.length)];
  
  const prompt = `You are a creative trivia question generator. Based on the following website content from ${companyName || content.title}, create exactly ${count} UNIQUE trivia questions.

IMPORTANT: Generate FRESH, DIFFERENT questions each time. ${selectedStyle}. Session ID: ${randomSeed}

Website URL: ${content.url}
Website Title: ${content.title}
${companyName ? `Company/Organization: ${companyName}` : ''}

Website Content:
${content.text.slice(0, 8000)}

Generate ${count} trivia questions about this company/website. Each question should:
1. Be about specific facts mentioned on the website (products, services, history, team, mission, etc.)
2. Have a single-word or very short answer (1-3 words max)
3. Be interesting and engaging
4. Have a definitively correct answer based on the content
5. Include 3 plausible but WRONG answers for multiple choice questions

Return ONLY a valid JSON array with exactly ${count} objects in this format:
[
  {
    "question": "What is [Company]'s main product?",
    "correctAnswer": "Answer",
    "fullAnswer": "Full Answer if needed",
    "wrongAnswers": ["Wrong1", "Wrong2", "Wrong3"]
  }
]

Important: Return ONLY the JSON array, no other text.`;

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.95,
      max_tokens: 1500,
    });

    const responseText = response.choices[0]?.message?.content || "";
    
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error("No JSON array found in response");
    }
    
    const parsed = JSON.parse(jsonMatch[0]);
    
    if (!Array.isArray(parsed) || parsed.length < count) {
      throw new Error(`Invalid response format - expected array of ${count} questions, got ${parsed.length}`);
    }

    // Generate all questions with choices first
    const rawQuestions: Question[] = parsed.slice(0, count).map((q: any) => {
      const wrongAnswers = q.wrongAnswers || [];
      const allChoices = wrongAnswers.length >= 3 
        ? shuffleArray([q.correctAnswer, ...wrongAnswers.slice(0, 3)])
        : undefined;
      
      return {
        id: randomUUID(),
        question: q.question,
        correctAnswer: q.correctAnswer,
        fullAnswer: q.fullAnswer || q.correctAnswer,
        type: "text" as QuestionType,
        choices: allChoices,
      };
    });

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
      console.warn(`[ScrapeService] WARNING: Only ${mcCount} multiple choice questions available (target: ${targetMC}). Some questions lacked valid wrong answers.`);
    }

    console.log(`[ScrapeService] Generated ${questions.length} questions successfully (${mcCount} MC, ${questions.length - mcCount} text)`);
    return questions;
  } catch (error) {
    console.error("[ScrapeService] Error generating questions:", error);
    throw new Error(`Failed to generate questions: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function scrapeAndGenerateQuestions(
  url: string,
  companyName?: string,
  count: number = 5
): Promise<Question[]> {
  try {
    const pages = await scrapeWebsiteMultiPage(url);
    return generateQuestionsFromMultiplePages(pages, companyName, count);
  } catch (error) {
    console.log(`[ScrapeService] Multi-page scrape failed, falling back to single page:`, error);
    const content = await scrapeWebsite(url);
    return generateQuestionsFromContent(content, companyName, count);
  }
}
