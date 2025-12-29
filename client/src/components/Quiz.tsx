import { useState, useEffect, useRef, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X, Clock, Trophy } from "lucide-react";
import type { Player, Question } from "@shared/schema";
import quizMeLogo from "@assets/QM-pro_1766377683526.png";

interface QuizQuestion {
  id: string;
  question: string;
  correctAnswer?: string;
  fullAnswer?: string;
  explanation?: string;
  type?: "multiple_choice" | "text";
  choices?: string[];
}

interface QuizProps {
  questions: QuizQuestion[];
  players: Player[];
  currentPlayerId: string;
  quizStartTime: number;
  onSubmitAnswer: (questionId: string, answer: string) => void;
  onTypingChange?: (questionId: string, isTyping: boolean) => void;
  answeredQuestions: Set<string>;
  answerResults: Map<string, { correct: boolean; partial: boolean }>;
  aiExplanations: Map<string, { explanation: string; correctAnswer: string }>;
}

export function Quiz({
  questions,
  players,
  currentPlayerId,
  quizStartTime,
  onSubmitAnswer,
  onTypingChange,
  answeredQuestions,
  answerResults,
  aiExplanations,
}: QuizProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const typingTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const currentlyTypingRef = useRef<Set<string>>(new Set());

  // Dynamic timer based on question count: ≤5=60s, 6-10=90s, 11-15=110s
  const getQuizDuration = (questionCount: number): number => {
    if (questionCount <= 5) return 60;
    if (questionCount <= 10) return 90;
    return 110;
  };

  const quizDuration = getQuizDuration(questions.length);
  const [timeLeft, setTimeLeft] = useState(quizDuration);

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - quizStartTime) / 1000);
      const remaining = Math.max(0, quizDuration - elapsed);
      setTimeLeft(remaining);
    }, 100);

    return () => clearInterval(interval);
  }, [quizStartTime, quizDuration]);

  // Cleanup typing timeouts on unmount
  useEffect(() => {
    return () => {
      // Clear all pending typing timeouts
      typingTimeoutsRef.current.forEach((timeout) => {
        clearTimeout(timeout);
      });
      typingTimeoutsRef.current.clear();
      currentlyTypingRef.current.clear();
    };
  }, []);

  // Handle typing indicator with debounce
  const handleTypingStart = useCallback((questionId: string) => {
    if (!onTypingChange) return;
    
    // Clear any existing timeout for this question
    const existingTimeout = typingTimeoutsRef.current.get(questionId);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }
    
    // Send typing started if not already typing
    if (!currentlyTypingRef.current.has(questionId)) {
      currentlyTypingRef.current.add(questionId);
      onTypingChange(questionId, true);
    }
    
    // Set timeout to stop typing after 2 seconds of inactivity
    const timeout = setTimeout(() => {
      currentlyTypingRef.current.delete(questionId);
      onTypingChange(questionId, false);
      typingTimeoutsRef.current.delete(questionId);
    }, 2000);
    
    typingTimeoutsRef.current.set(questionId, timeout);
  }, [onTypingChange]);

  const handleSubmit = (questionId: string) => {
    const answer = answers[questionId]?.trim();
    if (answer && !answeredQuestions.has(questionId)) {
      // Clear typing indicator immediately on submit
      if (onTypingChange && currentlyTypingRef.current.has(questionId)) {
        currentlyTypingRef.current.delete(questionId);
        onTypingChange(questionId, false);
        const timeout = typingTimeoutsRef.current.get(questionId);
        if (timeout) {
          clearTimeout(timeout);
          typingTimeoutsRef.current.delete(questionId);
        }
      }
      onSubmitAnswer(questionId, answer);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);
  const isUrgent = timeLeft <= 20;

  return (
    <div className="min-h-screen bg-background p-4 md:p-6 relative">
      {/* Logo - Sticky top center for desktop (fixed doesn't work inside overflow-auto containers) */}
      <div className="sticky top-4 left-0 right-0 z-50 hidden md:flex justify-center pointer-events-none" style={{ marginBottom: '-80px' }}>
        <img 
          src={quizMeLogo} 
          alt="QuizMe Pro" 
          className="h-[60px] w-auto pointer-events-auto"
          data-testid="img-logo-quiz"
        />
      </div>
      
      {/* Mobile Header - Compact horizontal layout */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-10 bg-background/95 backdrop-blur-sm border-b p-3">
        <div className="flex items-center justify-between gap-2">
          {/* Logo - Mobile */}
          <img 
            src={quizMeLogo} 
            alt="QuizMe Pro" 
            className="h-14 w-auto"
            data-testid="img-logo-quiz-mobile"
          />
          {/* Timer */}
          <div className="flex items-center gap-2">
            <Clock className={`w-4 h-4 ${isUrgent ? "text-destructive" : "text-primary"}`} />
            <span
              data-testid="text-timer-mobile"
              className={`text-2xl font-bold tabular-nums ${
                isUrgent ? "text-destructive" : "text-foreground"
              }`}
            >
              {formatTime(timeLeft)}
            </span>
          </div>
          {/* Compact Scoreboard */}
          <div className="flex items-center gap-2 overflow-x-auto">
            {sortedPlayers.map((player, idx) => (
              <div
                key={player.id}
                data-testid={`score-mobile-${player.id}`}
                className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs ${
                  player.id === currentPlayerId ? "bg-primary/10 text-primary" : "bg-muted"
                }`}
              >
                {idx === 0 && <Trophy className="w-3 h-3" />}
                <span className="font-medium truncate max-w-[60px]">{player.name}</span>
                <span className="font-bold">{player.score}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop Timer - Fixed top-left */}
      <div className="hidden md:block fixed top-4 left-4 z-10">
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Clock className={`w-5 h-5 ${isUrgent ? "text-destructive" : "text-primary"}`} />
            <span
              data-testid="text-timer"
              className={`text-4xl font-bold tabular-nums ${
                isUrgent ? "text-destructive" : "text-foreground"
              }`}
            >
              {formatTime(timeLeft)}
            </span>
          </div>
        </Card>
      </div>

      {/* Desktop Scoreboard - Fixed top-right */}
      <div className="hidden md:block fixed top-4 right-4 z-10">
        <Card className="p-4 min-w-[200px]">
          <div className="flex items-center gap-2 mb-3 pb-2 border-b">
            <Trophy className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">Scoreboard</h3>
          </div>
          <div className="space-y-2">
            {sortedPlayers.map((player) => (
              <div
                key={player.id}
                data-testid={`score-player-${player.id}`}
                className="flex items-center justify-between gap-4 py-2"
              >
                <span className={`font-semibold text-sm truncate ${
                  player.id === currentPlayerId ? "text-primary" : "text-foreground"
                }`}>
                  {player.name}
                  {player.id === currentPlayerId && (
                    <Badge variant="secondary" className="ml-2 text-xs">You</Badge>
                  )}
                </span>
                <span
                  data-testid={`text-score-${player.id}`}
                  className="text-xl font-bold tabular-nums text-foreground"
                >
                  {player.score}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Questions - Main content */}
      <div className="max-w-3xl mx-auto pt-16 md:pt-24 pb-8">
        <div className="space-y-6">
          {questions.map((question, index) => {
            const isAnswered = answeredQuestions.has(question.id);
            const result = answerResults.get(question.id);
            const isCorrect = result?.correct === true;
            const isPartial = result?.partial === true;

            return (
              <Card
                key={question.id}
                data-testid={`card-question-${index}`}
                className="p-6 border transition-shadow"
              >
                <div className="flex items-start gap-4">
                  <Badge
                    variant="secondary"
                    className="flex-shrink-0 mt-1"
                  >
                    Q{index + 1}
                  </Badge>
                  
                  <div className="flex-1 space-y-4">
                    <p className="text-xl font-medium text-foreground leading-relaxed">
                      {question.question}
                    </p>

                    {/* Multiple Choice Questions */}
                    {question.type === "multiple_choice" && question.choices ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {question.choices.map((choice, choiceIndex) => {
                            const isSelected = answers[question.id] === choice;
                            const isSelectedCorrect = isAnswered && isSelected && isCorrect;
                            const isSelectedWrong = isAnswered && isSelected && !isCorrect;
                            
                            return (
                              <Button
                                key={choiceIndex}
                                data-testid={`button-choice-${index}-${choiceIndex}`}
                                variant={isSelected && !isAnswered ? "default" : "outline"}
                                onClick={() => {
                                  if (!isAnswered && timeLeft > 0) {
                                    setAnswers({ ...answers, [question.id]: choice });
                                  }
                                }}
                                disabled={isAnswered || timeLeft === 0}
                                className={`h-auto min-h-12 py-3 px-4 text-left justify-start whitespace-normal ${
                                  isSelectedCorrect
                                    ? "bg-green-500 hover:bg-green-500 border-green-500 text-white"
                                    : isSelectedWrong
                                    ? "bg-red-500 hover:bg-red-500 border-red-500 text-white"
                                    : ""
                                }`}
                              >
                                <span className="font-medium mr-2">{String.fromCharCode(65 + choiceIndex)}.</span>
                                {choice}
                                {isSelectedCorrect && <Check className="w-4 h-4 ml-auto" />}
                              </Button>
                            );
                          })}
                        </div>
                        
                        {!isAnswered && answers[question.id] && (
                          <Button
                            data-testid={`button-submit-${index}`}
                            onClick={() => handleSubmit(question.id)}
                            disabled={timeLeft === 0}
                            className="w-full mt-2 font-semibold"
                          >
                            Submit Answer
                          </Button>
                        )}
                        
                        {isAnswered && (
                          <div className="flex items-center gap-2 mt-2">
                            {isCorrect ? (
                              <Check className="w-5 h-5 text-green-500" />
                            ) : (
                              <X className="w-5 h-5 text-red-500" />
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Text Input Questions */
                      <div className="flex flex-col gap-2 md:flex-row md:items-center">
                        <Input
                          data-testid={`input-answer-${index}`}
                          type="text"
                          placeholder="Type your answer..."
                          value={answers[question.id] || ""}
                          onChange={(e) => {
                            setAnswers({ ...answers, [question.id]: e.target.value });
                            handleTypingStart(question.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleSubmit(question.id);
                            }
                          }}
                          className={`h-12 text-lg w-full md:flex-1 ${
                            isAnswered
                              ? isCorrect
                                ? "border-2 border-green-500"
                                : isPartial
                                ? "border-2 border-yellow-500"
                                : "border-2 border-red-500"
                              : ""
                          }`}
                          disabled={isAnswered || timeLeft === 0}
                        />

                        {!isAnswered ? (
                          <Button
                            data-testid={`button-submit-${index}`}
                            onClick={() => handleSubmit(question.id)}
                            disabled={!answers[question.id]?.trim() || timeLeft === 0}
                            className="w-full md:w-auto px-8 py-3 font-semibold"
                          >
                            Submit
                          </Button>
                        ) : (
                          <div className="flex items-center gap-2 px-4">
                            {isCorrect ? (
                              <Check className="w-5 h-5 text-green-500" />
                            ) : (
                              <X className="w-5 h-5 text-red-500" />
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {isAnswered && (
                      <div className="space-y-2">
                        <p className={`text-sm font-medium ${
                          isCorrect 
                            ? "text-green-600" 
                            : isPartial 
                            ? "text-yellow-600" 
                            : "text-red-600"
                        }`}>
                          {isCorrect 
                            ? "Correct! +1 point" 
                            : isPartial
                            ? "Partial Credit! +0.5 points"
                            : "Incorrect"}
                        </p>
                        
                        {/* AI-generated explanation */}
                        {aiExplanations.has(question.id) && (
                          <Card className="p-4 bg-primary/5 border-primary/20">
                            <p className="text-sm font-semibold text-primary mb-1">
                              💡 Did you know?
                            </p>
                            <p className="text-sm text-foreground leading-relaxed">
                              {aiExplanations.get(question.id)?.explanation}
                            </p>
                          </Card>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
