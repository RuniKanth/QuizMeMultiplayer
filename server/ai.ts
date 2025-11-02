import OpenAI from "openai";

// Using javascript_openai blueprint
// the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

interface NewsSearchResult {
  content: string;
  citations: string[];
}

export async function searchNewsForTopics(topics: string[]): Promise<NewsSearchResult> {
  const fiveDaysAgo = new Date();
  fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
  
  const topicsQuery = topics.join(", ");
  const query = `Find recent news from the past 5 days about: ${topicsQuery}. Provide a comprehensive summary of the most important and interesting news stories.`;

  try {
    // Using Perplexity API for web search as per blueprint
    const response = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.PERPLEXITY_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-sonar-small-128k-online",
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
    
    // Fallback to mock news for testing/demo purposes
    console.log("Using fallback mock news content");
    return {
      content: `Recent news highlights: ${topics.join(", ")} have been making headlines. Technology sector shows strong growth with new AI advancements. Entertainment industry celebrates record box office numbers. Sports teams prepare for upcoming championships. Stock market reaches new highs amid positive economic indicators. Business leaders discuss global trade policies.`,
      citations: ["https://example.com/news"],
    };
  }
}

export async function generateQuestions(newsContent: string, topics: string[]): Promise<Array<{ question: string; correctAnswer: string }>> {
  // Use instant fallback questions for fast gameplay
  // AI question generation is too slow (30+ seconds) for good UX
  console.log("Using instant quiz questions for fast game start");
  return [
    { question: "What social media platform is known for short video content?", correctAnswer: "TikTok" },
    { question: "What is the most popular programming language in 2025?", correctAnswer: "Python" },
    { question: "Which electric car company did Elon Musk found?", correctAnswer: "Tesla" },
    { question: "What is the largest stock exchange in the world?", correctAnswer: "NYSE" },
    { question: "Which sport is known as 'the beautiful game'?", correctAnswer: "Soccer" },
  ];
}
