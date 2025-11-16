import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Lock, Clock, Trophy } from "lucide-react";
import type { Player, Question } from "@shared/schema";

interface QuizProps {
  questions: Omit<Question, "correctAnswer">[];
  players: Player[];
  currentPlayerId: string;
  quizStartTime: number;
  onSubmitAnswer: (questionId: string, answer: string) => void;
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
  answeredQuestions,
  answerResults,
  aiExplanations,
}: QuizProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState(90);

  useEffect(() => {
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - quizStartTime) / 1000);
      const remaining = Math.max(0, 90 - elapsed);
      setTimeLeft(remaining);
    }, 100);

    return () => clearInterval(interval);
  }, [quizStartTime]);

  const handleSubmit = (questionId: string) => {
    const answer = answers[questionId]?.trim();
    if (answer && !answeredQuestions.has(questionId)) {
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
    <div className="min-h-screen bg-background p-4 md:p-6">
      {/* Timer - Fixed top-left */}
      <div className="fixed top-4 left-4 z-10">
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

      {/* Scoreboard - Fixed top-right */}
      <div className="fixed top-4 right-4 z-10">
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
      <div className="max-w-3xl mx-auto pt-24 pb-8">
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

                    <div className="flex items-center gap-2">
                      <Input
                        data-testid={`input-answer-${index}`}
                        type="text"
                        placeholder="Your answer..."
                        value={answers[question.id] || ""}
                        onChange={(e) =>
                          setAnswers({ ...answers, [question.id]: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            handleSubmit(question.id);
                          }
                        }}
                        className={`h-12 text-lg flex-1 ${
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
                          className="px-8 py-3 font-semibold"
                        >
                          Submit
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2 px-4">
                          {isCorrect ? (
                            <Check className="w-5 h-5 text-green-500" />
                          ) : (
                            <Lock className="w-5 h-5 text-muted-foreground" />
                          )}
                        </div>
                      )}
                    </div>

                    {isAnswered && (
                      <div className="space-y-2">
                        <p className={`text-sm font-medium ${
                          isCorrect 
                            ? "text-green-600" 
                            : isPartial 
                            ? "text-yellow-600" 
                            : "text-muted-foreground"
                        }`}>
                          {isCorrect 
                            ? "Correct! +1 point" 
                            : isPartial
                            ? "Partial Credit! +0.5 points"
                            : "Submitted"}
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
