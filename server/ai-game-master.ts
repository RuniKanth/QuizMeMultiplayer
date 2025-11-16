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
 */
export async function evaluateAnswer(
  playerAnswer: string,
  correctAnswer: string,
  fullAnswer?: string,
  question?: string
): Promise<AnswerEvaluation> {
  try {
    const prompt = `You are evaluating a quiz answer. 

Question: ${question || "N/A"}
Correct answer (single word): ${correctAnswer}
Full correct answer: ${fullAnswer || correctAnswer}
Player's answer: ${playerAnswer}

Determine if the player's answer is:
1. CORRECT - Player's answer matches the correct answer (exact match, synonym, abbreviation, or reasonable variation)
2. PARTIAL - Player's answer shows some understanding but is incomplete or imprecise
3. INCORRECT - Player's answer is wrong

Return JSON: { "verdict": "correct" | "partial" | "incorrect", "confidence": 0.0-1.0, "reasoning": "brief explanation" }`;

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: "You are a fair quiz evaluator. Be generous with synonyms and abbreviations. Single-word answers should match the key concept.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      response_format: { type: "json_object" },
      max_completion_tokens: 150,
    });

    const result = JSON.parse(response.choices[0].message.content || "{}");
    
    return {
      isCorrect: result.verdict === "correct",
      partialCredit: result.verdict === "partial",
      confidence: result.confidence || 0.8,
      reasoning: result.reasoning || "",
    };
  } catch (error) {
    console.error("[AI Game Master] Error evaluating answer:", error);
    // Fallback to simple case-insensitive match
    const isMatch = playerAnswer.toLowerCase().trim() === correctAnswer.toLowerCase().trim();
    return {
      isCorrect: isMatch,
      partialCredit: false,
      confidence: 1.0,
      reasoning: isMatch ? "Exact match" : "Does not match",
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
          content: "You are an enthusiastic game show host providing interesting facts. Keep explanations concise (2-3 sentences), engaging, and educational. Focus on why this answer is interesting or surprising.",
        },
        {
          role: "user",
          content: `Question: ${question}\nAnswer: ${answer}\n\nProvide a brief, fascinating fact or explanation about this answer. Make it conversational and fun, as if you're a game show host.`,
        },
      ],
      max_completion_tokens: 150,
    });

    return response.choices[0].message.content?.trim() || "Interesting fact!";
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
