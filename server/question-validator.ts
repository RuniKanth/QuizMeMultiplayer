import "./env";
import { GoogleGenAI } from "@google/genai";
import type { Question } from "@shared/schema";

const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function needsMultipleChoiceConversion(question: Question): boolean {
  // If it's already a valid multiple choice question with choices, skip
  if (question.type === "multiple_choice" && question.choices && question.choices.length >= 2) {
    return false;
  }
  
  // IMPORTANT: Respect intentional text questions - don't convert them!
  // Text questions are intentionally set to create a mix of question types
  if (question.type === "text") {
    return false;
  }
  
  // Only convert questions that are marked as multiple_choice but missing choices
  // or questions with undefined type that look like they should be MC
  const questionText = question.question.toLowerCase();
  const mcPhrases = [
    "which of the following",
    "which of these",
    "which one of",
    "select the correct",
    "choose the correct",
    "pick the correct",
  ];
  
  const foundPhrase = mcPhrases.find(phrase => questionText.includes(phrase));
  if (foundPhrase) {
    console.log(`[QuestionValidator] Question needs MC conversion (contains "${foundPhrase}"): "${question.question.substring(0, 60)}..."`);
    return true;
  }
  return false;
}

export async function validateAndFixQuestions(questions: Question[]): Promise<Question[]> {
  const questionsNeedingFix = questions.filter(needsMultipleChoiceConversion);
  
  if (questionsNeedingFix.length === 0) {
    return questions;
  }
  
  console.log(`[QuestionValidator] Found ${questionsNeedingFix.length} questions needing MC conversion`);
  
  const fixedQuestions = new Map<string, Question>();
  
  for (const q of questionsNeedingFix) {
    try {
      const fixed = await convertToMultipleChoice(q);
      if (fixed) {
        fixedQuestions.set(q.id, fixed);
        console.log(`[QuestionValidator] Fixed: "${q.question.substring(0, 50)}..."`);
      }
    } catch (error) {
      console.error(`[QuestionValidator] Failed to fix question: ${error}`);
    }
  }
  
  return questions.map(q => fixedQuestions.get(q.id) || q);
}

async function convertToMultipleChoice(question: Question): Promise<Question | null> {
  const prompt = `You are a trivia question formatter. Given a question that implies multiple choice but is missing answer options, generate 3 plausible but incorrect answer choices.

Question: "${question.question}"
Correct Answer: "${question.correctAnswer}"

Generate exactly 3 wrong answers that:
1. Are plausible alternatives to the correct answer
2. Are clearly different from the correct answer
3. Are the same type/category as the correct answer
4. Are not variations of the correct answer

Respond with ONLY a JSON array of 3 wrong answers, nothing else:
["wrong1", "wrong2", "wrong3"]`;

  try {
    const response = await gemini.models.generateContent({
      model: "gemini-2.0-flash",
      contents: prompt,
    });
    
    const text = response.text?.trim() || "";
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    
    if (!jsonMatch) {
      console.error("[QuestionValidator] No JSON array in response");
      return null;
    }
    
    const wrongAnswers = JSON.parse(jsonMatch[0]) as string[];
    
    if (!Array.isArray(wrongAnswers) || wrongAnswers.length < 3) {
      console.error("[QuestionValidator] Invalid wrong answers format");
      return null;
    }
    
    const allChoices = shuffleArray([question.correctAnswer, ...wrongAnswers.slice(0, 3)]);
    
    return {
      ...question,
      type: "multiple_choice",
      choices: allChoices,
    };
  } catch (error) {
    console.error("[QuestionValidator] Gemini error:", error);
    return null;
  }
}
