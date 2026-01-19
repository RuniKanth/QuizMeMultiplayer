import "./env";
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Calculate Levenshtein distance between two strings
function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];
  
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  
  return matrix[b.length][a.length];
}

// Calculate similarity ratio (0-1)
function stringSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  const distance = levenshteinDistance(a, b);
  return 1 - distance / maxLen;
}

/**
 * AI Game Master - Provides intelligent quiz enhancements
 * - Natural language answer evaluation
 * - AI-generated fun facts and explanations
 * - Post-game performance insights
 */

interface AnswerEvaluation {
  isCorrect: boolean;
  partialCredit: boolean;
  confidence: number;
  reasoning: string;
}

/**
 * Evaluate player answer using AI for flexible natural language matching
 * Examples: "CPU" vs "Central Processing Unit" vs "processor"
 * Optimized for speed: uses fast string matching for multiple choice, AI only for text answers
 */
export async function evaluateAnswer(
  playerAnswer: string,
  correctAnswer: string,
  fullAnswer?: string,
  question?: string,
  isMultipleChoice?: boolean
): Promise<AnswerEvaluation> {
  const playerTrimmed = playerAnswer.toLowerCase().trim();
  const correctTrimmed = correctAnswer.toLowerCase().trim();
  const fullTrimmed = (fullAnswer || correctAnswer).toLowerCase().trim();
  
  // Fast path: exact match (works instantly for multiple choice)
  if (playerTrimmed === correctTrimmed || playerTrimmed === fullTrimmed) {
    return {
      isCorrect: true,
      partialCredit: false,
      confidence: 1.0,
      reasoning: "Exact match",
    };
  }
  
  // For multiple choice, if not exact match, it's wrong (instant)
  if (isMultipleChoice) {
    return {
      isCorrect: false,
      partialCredit: false,
      confidence: 1.0,
      reasoning: "Multiple choice selection does not match",
    };
  }
  
  // Fast path: Very high similarity (>= 90%) = correct (handles typos like "Mumtaz" vs "Mumtaj")
  const similarityToCorrect = stringSimilarity(playerTrimmed, correctTrimmed);
  const similarityToFull = stringSimilarity(playerTrimmed, fullTrimmed);
  const bestSimilarity = Math.max(similarityToCorrect, similarityToFull);
  
  if (bestSimilarity >= 0.9) {
    console.log(`[AI Game Master] High similarity (${(bestSimilarity * 100).toFixed(0)}%): "${playerAnswer}" ≈ "${correctAnswer}" -> CORRECT`);
    return {
      isCorrect: true,
      partialCredit: false,
      confidence: bestSimilarity,
      reasoning: `High similarity match (${(bestSimilarity * 100).toFixed(0)}%)`,
    };
  }
  
  // Medium similarity (70-89%) = partial credit
  if (bestSimilarity >= 0.7) {
    console.log(`[AI Game Master] Medium similarity (${(bestSimilarity * 100).toFixed(0)}%): "${playerAnswer}" ~ "${correctAnswer}" -> PARTIAL`);
    return {
      isCorrect: false,
      partialCredit: true,
      confidence: bestSimilarity,
      reasoning: `Partial match (${(bestSimilarity * 100).toFixed(0)}% similar)`,
    };
  }
  
  // Fast path: Check if player answer is a significant part of the correct answer (partial name match)
  // e.g., "Thomas" for "Thomas Edison", "Washington" for "George Washington"
  const correctWords = correctTrimmed.split(/\s+/);
  const fullWords = fullTrimmed.split(/\s+/);
  const allCorrectWords = Array.from(new Set(correctWords.concat(fullWords)));
  
  // Check if player's answer matches any word in the correct answer (and answer has multiple words)
  if (allCorrectWords.length > 1) {
    const playerWords = playerTrimmed.split(/\s+/);
    
    // Check if any player word matches a correct word with high similarity
    for (const playerWord of playerWords) {
      for (const correctWord of allCorrectWords) {
        const wordSimilarity = stringSimilarity(playerWord, correctWord);
        // If player word is at least 3 chars and matches a correct word well
        if (playerWord.length >= 3 && wordSimilarity >= 0.85) {
          console.log(`[AI Game Master] Partial name match: "${playerAnswer}" contains "${correctWord}" from "${correctAnswer}" -> PARTIAL`);
          return {
            isCorrect: false,
            partialCredit: true,
            confidence: 0.75,
            reasoning: `Partial name match: "${playerWord}" matches "${correctWord}"`,
          };
        }
      }
    }
    
    // Also check if player answer is contained in correct answer
    if (playerTrimmed.length >= 3 && (correctTrimmed.includes(playerTrimmed) || fullTrimmed.includes(playerTrimmed))) {
      console.log(`[AI Game Master] Substring match: "${playerAnswer}" is part of "${correctAnswer}" -> PARTIAL`);
      return {
        isCorrect: false,
        partialCredit: true,
        confidence: 0.7,
        reasoning: `Player answer is contained in correct answer`,
      };
    }
  }
  
  // For text answers, use AI for flexible matching (but with faster model)
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are a fair quiz evaluator. Be GENEROUS with partial credit.

PARTIAL CREDIT rules (give "partial" verdict):
- Player gives part of the correct answer (e.g., "Joe" for "Injun Joe", "Washington" for "George Washington")
- Player gives a close synonym or alternate spelling
- Player gives the first name when last name is correct answer, or vice versa
- Player's answer contains the key identifying element but is incomplete

CORRECT rules (give "correct" verdict):
- Exact match or very close match
- Common abbreviations (e.g., "NY" for "New York")
- Minor spelling errors that don't change meaning

INCORRECT rules (give "incorrect" verdict):
- Completely wrong answer
- Different person/place/thing entirely

Return JSON: {"verdict":"correct"|"partial"|"incorrect","confidence":0.0-1.0,"reasoning":"brief"}`,
        },
        {
          role: "user",
          content: `Correct answer: ${correctAnswer}. Full answer: ${fullAnswer || correctAnswer}. Player answer: ${playerAnswer}. Is it correct?`,
        },
      ],
      response_format: { type: "json_object" },
      max_completion_tokens: 80,
    });

    const result = JSON.parse(response.choices[0].message.content || "{}");
    
    // Validate response has expected fields
    const verdict = result.verdict;
    if (!verdict || !["correct", "partial", "incorrect"].includes(verdict)) {
      // Invalid response - fallback to string match
      console.warn("[AI Game Master] Invalid AI response, using fallback");
      return {
        isCorrect: playerTrimmed === correctTrimmed,
        partialCredit: false,
        confidence: 1.0,
        reasoning: "Fallback - invalid AI response",
      };
    }
    
    return {
      isCorrect: verdict === "correct",
      partialCredit: verdict === "partial",
      confidence: result.confidence || 0.9,
      reasoning: result.reasoning || "",
    };
  } catch (error) {
    console.error("[AI Game Master] Error evaluating answer:", error);
    // Fallback to simple case-insensitive match
    return {
      isCorrect: playerTrimmed === correctTrimmed,
      partialCredit: false,
      confidence: 1.0,
      reasoning: "Fallback match",
    };
  }
}

/**
 * Generate AI explanation / fun fact about the correct answer
 */
export async function generateExplanation(
  question: string,
  correctAnswer: string,
  fullAnswer?: string
): Promise<string> {
  try {
    const answer = fullAnswer || correctAnswer;
    
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `You explain why quiz answers are correct. RULES:
1. Start with "The answer is [answer] because..." or similar phrasing that states the answer
2. ONLY include facts you are 100% certain about
3. NEVER invent specific numbers, dates, statistics, or details
4. Keep it to 1-2 short sentences
5. If you don't know anything about the topic, just say "The correct answer is [answer]."
6. NEVER say "That's correct!" or "Great answer!" - always explain the answer itself`,
        },
        {
          role: "user",
          content: `Question: ${question}\nCorrect Answer: ${answer}\n\nExplain why this is the answer. Always state what the answer is.`,
        },
      ],
      max_completion_tokens: 100,
    });

    return response.choices[0].message.content?.trim() || `The correct answer is ${answer}.`;
  } catch (error) {
    console.error("[AI Game Master] Error generating explanation:", error);
    return `The correct answer is ${fullAnswer || correctAnswer}.`;
  }
}

/**
 * Generate post-game insights analyzing player performance
 */
export async function generatePostGameInsights(
  players: Array<{
    name: string;
    score: number;
    answers: Record<string, string>;
  }>,
  questions: Array<{
    question: string;
    correctAnswer: string;
    fullAnswer?: string;
  }>
): Promise<string> {
  try {
    // Build performance summary
    const performanceSummary = players.map(player => {
      const totalAnswers = Object.keys(player.answers).length;
      const correctCount = player.score;
      const accuracy = totalAnswers > 0 ? (correctCount / totalAnswers) * 100 : 0;
      
      return {
        name: player.name,
        score: player.score,
        totalAnswers,
        accuracy: Math.round(accuracy),
      };
    }).sort((a, b) => b.score - a.score);

    const summary = performanceSummary.map(p => 
      `${p.name}: ${p.score}/${p.totalAnswers} correct (${p.accuracy}%)`
    ).join("\n");

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: "You are an encouraging game show host providing personalized feedback. Be positive, specific, and motivating. Highlight interesting patterns in performance. Keep it conversational and fun (3-4 sentences max).",
        },
        {
          role: "user",
          content: `Game Results:\n${summary}\n\nProvide brief, personalized insights about this game. Celebrate the winner, acknowledge all players' efforts, and offer encouraging words. Make it feel like a friendly game show wrap-up.`,
        },
      ],
      max_completion_tokens: 200,
    });

    return response.choices[0].message.content?.trim() || "Great game, everyone!";
  } catch (error) {
    console.error("[AI Game Master] Error generating insights:", error);
    const winner = players.sort((a, b) => b.score - a.score)[0];
    return `Congratulations to ${winner?.name || 'the winner'}! Great game, everyone!`;
  }
}

/**
 * Batch generate explanations for all questions (used during results phase)
 */
export async function generateAllExplanations(
  questions: Array<{
    id: string;
    question: string;
    correctAnswer: string;
    fullAnswer?: string;
  }>
): Promise<Record<string, string>> {
  const explanations: Record<string, string> = {};
  
  // Generate explanations in parallel (with limit to avoid rate limits)
  const batchSize = 3;
  for (let i = 0; i < questions.length; i += batchSize) {
    const batch = questions.slice(i, i + batchSize);
    const promises = batch.map(async (q) => {
      const explanation = await generateExplanation(q.question, q.correctAnswer, q.fullAnswer);
      return { id: q.id, explanation };
    });
    
    const results = await Promise.all(promises);
    for (const { id, explanation } of results) {
      explanations[id] = explanation;
    }
  }
  
  return explanations;
}
