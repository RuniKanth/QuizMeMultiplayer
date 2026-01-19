import "./env";
import OpenAI from "openai";

// Using javascript_openai blueprint
// the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

interface NewsSearchResult {
  content: string;
  citations: string[];
}

export async function searchNewsForTopics(topics: string[]): Promise<NewsSearchResult> {
  const topicsQuery = topics.join(", ");
  const query = `Find recent news from the past week about: ${topicsQuery}. Provide a comprehensive summary of the most important and interesting news stories.`;

  try {
    // Using Perplexity API for web search as per blueprint
    const response = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.PERPLEXITY_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sonar",
        messages: [
          {
            role: "system",
            content: "You are a news aggregator. Provide factual, recent news summaries.",
          },
          {
            role: "user",
            content: query,
          },
        ],
        search_recency_filter: "week",
        return_images: false,
        return_related_questions: false,
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`Perplexity API error (${response.status}):`, errorBody);
      throw new Error(`Perplexity API error: ${response.status} - ${errorBody}`);
    }

    const data = await response.json();
    const content = data.choices[0]?.message?.content || "";
    const citations = data.citations || [];

    return { content, citations };
  } catch (error) {
    console.error("Error searching news:", error);
    throw error; // Don't use mock news - fail properly
  }
}

// Question bank organized by topic
const QUESTION_BANK: Record<string, Array<{ question: string; correctAnswer: string }>> = {
  "Current Events": [
    { question: "Which social media platform recently changed its name to X?", correctAnswer: "Twitter" },
    { question: "What technology is behind ChatGPT?", correctAnswer: "AI" },
    { question: "Which country hosted the 2024 Olympics?", correctAnswer: "France" },
    { question: "What does EV stand for in modern vehicles?", correctAnswer: "Electric" },
  ],
  "Sports": [
    { question: "Which sport is known as 'the beautiful game'?", correctAnswer: "Soccer" },
    { question: "How many players are on a basketball team?", correctAnswer: "Five" },
    { question: "Which country won the 2022 FIFA World Cup?", correctAnswer: "Argentina" },
    { question: "What sport uses a puck?", correctAnswer: "Hockey" },
  ],
  "Entertainment": [
    { question: "What streaming service produces Stranger Things?", correctAnswer: "Netflix" },
    { question: "Which superhero is known as the Dark Knight?", correctAnswer: "Batman" },
    { question: "What social media platform is known for short video content?", correctAnswer: "TikTok" },
    { question: "Which movie won Best Picture at the 2024 Oscars?", correctAnswer: "Oppenheimer" },
  ],
  "Lifestyle": [
    { question: "What drink contains the most caffeine?", correctAnswer: "Coffee" },
    { question: "Which yoga pose is also called downward-facing dog?", correctAnswer: "Adho" },
    { question: "What is the most popular pet in America?", correctAnswer: "Dog" },
    { question: "Which vitamin comes from sunlight?", correctAnswer: "D" },
  ],
  "History": [
    { question: "Which country built the Great Wall?", correctAnswer: "China" },
    { question: "Who was the first US President?", correctAnswer: "Washington" },
    { question: "Which city was the Roman Empire's capital?", correctAnswer: "Rome" },
    { question: "What year did World War II end?", correctAnswer: "1945" },
  ],
  "Geography": [
    { question: "Which is the largest ocean?", correctAnswer: "Pacific" },
    { question: "What is the capital of France?", correctAnswer: "Paris" },
    { question: "Which continent is the Sahara Desert on?", correctAnswer: "Africa" },
    { question: "What is the longest river in the world?", correctAnswer: "Nile" },
  ],
  "Civics": [
    { question: "How many branches are in the US government?", correctAnswer: "Three" },
    { question: "What is the supreme law of the land in the US?", correctAnswer: "Constitution" },
    { question: "Who is the current Vice President of the United States?", correctAnswer: "Harris" },
    { question: "What is the minimum voting age in the US?", correctAnswer: "Eighteen" },
  ],
  "Technology": [
    { question: "What is the most popular programming language in 2025?", correctAnswer: "Python" },
    { question: "Which company created the iPhone?", correctAnswer: "Apple" },
    { question: "What does CPU stand for?", correctAnswer: "Central" },
    { question: "Which operating system uses a penguin as its mascot?", correctAnswer: "Linux" },
  ],
  "Business": [
    { question: "Which electric car company did Elon Musk found?", correctAnswer: "Tesla" },
    { question: "What does CEO stand for?", correctAnswer: "Chief" },
    { question: "Which company owns Instagram?", correctAnswer: "Meta" },
    { question: "What cryptocurrency is also called digital gold?", correctAnswer: "Bitcoin" },
  ],
  "Stock Market": [
    { question: "What is the largest stock exchange in the world?", correctAnswer: "NYSE" },
    { question: "What does IPO stand for?", correctAnswer: "Initial" },
    { question: "Which index tracks the 500 largest US companies?", correctAnswer: "S&P" },
    { question: "What is the stock symbol for Apple?", correctAnswer: "AAPL" },
  ],
};

// Generate AI questions from news content
export async function generateAIQuestions(newsContent: string, topics: string[]): Promise<Array<{ question: string; correctAnswer: string }>> {
  try {
    console.log("[AI] Generating questions from news using OpenAI...");
    const response = await openai.chat.completions.create({
      model: "gpt-5",
      messages: [
        {
          role: "system",
          content: `You are a professional quiz master creating engaging trivia questions from recent news. 

IMPORTANT RULES:
1. Create proper, well-formed questions that read naturally
2. DO NOT just copy/paste news statements - transform them into actual questions
3. Each question must be clear, specific, and interesting
4. Each answer must be exactly ONE WORD (person's last name, company name, country, number, etc.)
5. Questions should test knowledge of the news facts, not just restate them

GOOD EXAMPLES:
- "Which company announced record profits in cloud computing this quarter?" → Answer: "Amazon"
- "Which country hosted the recent climate summit?" → Answer: "Egypt"
- "What streaming service raised its subscription price this week?" → Answer: "Netflix"

BAD EXAMPLES (DO NOT DO THIS):
- "Which company's cloud business grew revenue by 40%?" (Too generic, reads like a news headline)
- "CEO of which company stepped down?" (Awkward phrasing)

Topics: ${topics.join(", ")}. Return your response in JSON format.`,
        },
        {
          role: "user",
          content: `Based on this recent news:\n\n${newsContent}\n\nCreate 5 engaging trivia questions with single-word answers. Make each question sound natural and interesting, not like a copy-pasted news statement. Return JSON in this exact format: { "questions": [{ "question": "string", "correctAnswer": "string" }] }`,
        },
      ],
      response_format: { type: "json_object" },
      max_completion_tokens: 2048,
    });

    const result = JSON.parse(response.choices[0].message.content || "{}");
    
    if (!result.questions || !Array.isArray(result.questions)) {
      throw new Error("Invalid response format from OpenAI");
    }

    // Ensure we have exactly 5 questions and validate single-word answers
    const questions = result.questions.slice(0, 5).map((q: any) => ({
      question: q.question,
      correctAnswer: q.correctAnswer.trim().split(/\s+/)[0], // Take only the first word if multiple words provided
    }));

    if (questions.length < 5) {
      throw new Error("Not enough questions generated");
    }

    console.log("[AI] Successfully generated 5 questions from news");
    return questions;
  } catch (error) {
    console.error("[AI] Error generating questions:", error);
    throw error;
  }
}

// Fallback: Generate questions from static bank
export function generateFallbackQuestions(topics: string[]): Array<{ question: string; correctAnswer: string }> {
  console.log("[Fallback] Using question bank for topics:", topics);
  
  const questions: Array<{ question: string; correctAnswer: string }> = [];
  const usedQuestions = new Set<string>();
  
  // For each topic, pick a random question
  for (const topic of topics) {
    const topicQuestions = QUESTION_BANK[topic] || [];
    
    if (topicQuestions.length === 0) {
      continue;
    }
    
    // Randomly select a question from this topic that we haven't used
    const availableQuestions = topicQuestions.filter(q => !usedQuestions.has(q.question));
    
    if (availableQuestions.length > 0) {
      const randomIndex = Math.floor(Math.random() * availableQuestions.length);
      const selectedQuestion = availableQuestions[randomIndex];
      questions.push(selectedQuestion);
      usedQuestions.add(selectedQuestion.question);
    }
  }
  
  // If we don't have exactly 5 questions, fill in with random ones from any topic
  if (questions.length < 5) {
    const allQuestions = Object.values(QUESTION_BANK).flat();
    const availableQuestions = allQuestions.filter(q => !usedQuestions.has(q.question));
    
    while (questions.length < 5 && availableQuestions.length > 0) {
      const randomIndex = Math.floor(Math.random() * availableQuestions.length);
      const selectedQuestion = availableQuestions[randomIndex];
      questions.push(selectedQuestion);
      usedQuestions.add(selectedQuestion.question);
      availableQuestions.splice(randomIndex, 1);
    }
  }
  
  return questions.slice(0, 5);
}
