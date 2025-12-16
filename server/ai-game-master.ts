import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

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
  
  // For text answers, use AI for flexible matching (but with faster model)
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "You are a fair quiz evaluator. Be generous with synonyms and abbreviations. Return JSON: {\"verdict\":\"correct\"|\"partial\"|\"incorrect\",\"confidence\":0.0-1.0,\"reasoning\":\"brief\"}",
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
          content: `You are a quiz host providing brief context about answers. CRITICAL RULES:
1. ONLY state facts you are 100% certain about from well-known public knowledge
2. NEVER invent specific numbers, dates, statistics, or details you don't know for certain
3. If you don't have reliable information about this specific topic, simply say something like "Great answer!" or "That's correct!"
4. Keep it to 1-2 short sentences maximum
5. Do NOT make up organizational details, grant amounts, founding dates, or other specifics
6. If the answer is about a specific company/organization you don't have verified info about, just confirm the answer is correct without adding unverified details`,
        },
        {
          role: "user",
          content: `Question: ${question}\nCorrect Answer: ${answer}\n\nProvide a brief, accurate response. Only include facts you're certain about.`,
        },
      ],
      max_completion_tokens: 100,
    });

    return response.choices[0].message.content?.trim() || "Great answer!";
  } catch (error) {
    console.error("[AI Game Master] Error generating explanation:", error);
    return `The correct answer is ${fullAnswer || correctAnswer}!`;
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
