// Open Trivia Database API client for verified trivia questions
// Documentation: https://opentdb.com/api_config.php

interface OpenTDBQuestion {
  category: string;
  type: string;
  difficulty: string;
  question: string;
  correct_answer: string;
  incorrect_answers: string[];
}

interface OpenTDBResponse {
  response_code: number;
  results: OpenTDBQuestion[];
}

// Map our topics to Open Trivia DB category IDs
// Note: "Current Events" is handled by current-events-service.ts (agentic scraping)
const TOPIC_TO_CATEGORY_MAP: Record<string, number> = {
  "Sports": 21,             // Sports
  "Entertainment": 11,      // Entertainment: Film
  "Lifestyle": 17,          // Science & Nature (health/wellness)
  "History": 23,            // History
  "Geography": 22,          // Geography
  "Civics": 24,            // Politics
  "Technology": 18,         // Science: Computers
  "Business": 9,            // General Knowledge
  "Stock Market": 9,        // General Knowledge
};

// Current Events is handled specially by agentic scraping
export function isCurrentEventsTopic(topic: string): boolean {
  return topic === "Current Events";
}

// Decode HTML entities in Open Trivia DB responses
function decodeHTMLEntities(text: string): string {
  const entities: Record<string, string> = {
    '&quot;': '"',
    '&#039;': "'",
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&rsquo;': "'",
    '&ldquo;': '"',
    '&rdquo;': '"',
    '&hellip;': '...',
    '&ndash;': '–',
    '&mdash;': '—',
  };
  
  let decoded = text;
  for (const [entity, char] of Object.entries(entities)) {
    decoded = decoded.replace(new RegExp(entity, 'g'), char);
  }
  
  // Handle numeric entities
  decoded = decoded.replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num)));
  decoded = decoded.replace(/&#x([0-9A-Fa-f]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  
  return decoded;
}

// No longer extract single-word - we keep the full verified answer from OpenTDB

// Shuffle array using Fisher-Yates algorithm
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Fetch verified trivia questions from Open Trivia Database
 * @param topics - Array of topic strings
 * @param count - Number of questions to fetch (default: 5)
 * @returns Array of questions with correct answers and choices for multiple choice
 */
export async function fetchTriviaQuestions(
  topics: string[],
  count: number = 5
): Promise<Array<{ 
  question: string; 
  correctAnswer: string; 
  fullAnswer: string; 
  type: "multiple_choice" | "text";
  choices?: string[];
}>> {
  try {
    console.log(`[OpenTriviaDB] Fetching ${count} questions for topics:`, topics);
    
    const questions: Array<{ 
      question: string; 
      correctAnswer: string; 
      fullAnswer: string;
      type: "multiple_choice" | "text";
      choices?: string[];
    }> = [];
    const questionsPerTopic = Math.ceil(count / topics.length);
    
    // Fetch questions for each topic
    for (const topic of topics) {
      const categoryId = TOPIC_TO_CATEGORY_MAP[topic];
      
      if (!categoryId) {
        console.warn(`[OpenTriviaDB] No category mapping for topic: ${topic}`);
        continue;
      }
      
      const url = new URL('https://opentdb.com/api.php');
      url.searchParams.set('amount', questionsPerTopic.toString());
      url.searchParams.set('category', categoryId.toString());
      url.searchParams.set('type', 'multiple'); // Multiple choice questions
      
      const response = await fetch(url.toString());
      
      if (!response.ok) {
        console.error(`[OpenTriviaDB] HTTP error: ${response.status}`);
        continue;
      }
      
      const data: OpenTDBResponse = await response.json();
      
      if (data.response_code !== 0) {
        console.error(`[OpenTriviaDB] API error code: ${data.response_code}`);
        continue;
      }
      
      // Process questions - 3 out of 5 will be multiple choice
      for (const q of data.results) {
        const decodedQuestion = decodeHTMLEntities(q.question);
        const correctAnswer = decodeHTMLEntities(q.correct_answer);
        const incorrectAnswers = q.incorrect_answers.map(decodeHTMLEntities);
        
        // Determine if this should be multiple choice (roughly 60% = 3 out of 5)
        const isMultipleChoice = questions.length % 5 < 3; // First 3 of every 5 are multiple choice
        
        if (isMultipleChoice) {
          // Shuffle all choices together
          const allChoices = shuffleArray([correctAnswer, ...incorrectAnswers]);
          questions.push({
            question: decodedQuestion,
            correctAnswer: correctAnswer,
            fullAnswer: correctAnswer,
            type: "multiple_choice",
            choices: allChoices,
          });
        } else {
          questions.push({
            question: decodedQuestion,
            correctAnswer: correctAnswer,
            fullAnswer: correctAnswer,
            type: "text",
          });
        }
        
        if (questions.length >= count) {
          break;
        }
      }
      
      if (questions.length >= count) {
        break;
      }
      
      // Rate limit: 1 request per 5 seconds
      if (topics.indexOf(topic) < topics.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 5100));
      }
    }
    
    // If we didn't get enough questions, fetch more from General Knowledge
    if (questions.length < count) {
      const remaining = count - questions.length;
      const url = new URL('https://opentdb.com/api.php');
      url.searchParams.set('amount', remaining.toString());
      url.searchParams.set('category', '9'); // General Knowledge
      url.searchParams.set('type', 'multiple');
      
      const response = await fetch(url.toString());
      const data: OpenTDBResponse = await response.json();
      
      if (data.response_code === 0) {
        for (const q of data.results) {
          const decodedQuestion = decodeHTMLEntities(q.question);
          const correctAnswer = decodeHTMLEntities(q.correct_answer);
          const incorrectAnswers = q.incorrect_answers.map(decodeHTMLEntities);
          
          // Continue the pattern - determine based on current length
          const isMultipleChoice = questions.length % 5 < 3;
          
          if (isMultipleChoice) {
            const allChoices = shuffleArray([correctAnswer, ...incorrectAnswers]);
            questions.push({
              question: decodedQuestion,
              correctAnswer: correctAnswer,
              fullAnswer: correctAnswer,
              type: "multiple_choice",
              choices: allChoices,
            });
          } else {
            questions.push({
              question: decodedQuestion,
              correctAnswer: correctAnswer,
              fullAnswer: correctAnswer,
              type: "text",
            });
          }
        }
      }
    }
    
    // Final pass: Guarantee exactly 3 multiple choice and 2 text questions
    const finalQuestions = questions.slice(0, count);
    let mcCount = 0;
    for (let i = 0; i < finalQuestions.length; i++) {
      if (mcCount < 3 && finalQuestions[i].choices && finalQuestions[i].choices!.length >= 4) {
        finalQuestions[i].type = "multiple_choice";
        mcCount++;
      } else {
        finalQuestions[i].type = "text";
        delete finalQuestions[i].choices;
      }
    }
    
    if (mcCount < 3) {
      console.warn(`[OpenTriviaDB] WARNING: Only ${mcCount} multiple choice questions available (target: 3). Some questions lacked valid choices.`);
    }
    
    console.log(`[OpenTriviaDB] Successfully fetched ${finalQuestions.length} verified questions (${mcCount} MC, ${finalQuestions.length - mcCount} text)`);
    return finalQuestions;
  } catch (error) {
    console.error('[OpenTriviaDB] Error fetching questions:', error);
    throw error;
  }
}
