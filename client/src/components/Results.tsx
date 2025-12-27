import { useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trophy, Medal, Award, Check, X, Loader2 } from "lucide-react";
import type { Player } from "@shared/schema";
import quizMeLogo from "@assets/QM-pro_1766377683526.png";

interface ResultsProps {
  players: Player[];
  winners: Player[];
  questions: Array<{ id: string; question: string; correctAnswer: string }>;
  onPlayAgain: () => void;
  postGameInsights: string | null;
  isLoadingNewGame?: boolean;
}

export function Results({ players, winners, questions, onPlayAgain, postGameInsights, isLoadingNewGame = false }: ResultsProps) {
  // Scroll to top when results are shown so users see the winner
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);
  const topScore = sortedPlayers[0]?.score || 0;

  const getPositionIcon = (index: number) => {
    switch (index) {
      case 0:
        return <Trophy className="w-6 h-6 text-yellow-500" />;
      case 1:
        return <Medal className="w-6 h-6 text-gray-400" />;
      case 2:
        return <Award className="w-6 h-6 text-orange-600" />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col p-4">
      <div className="flex justify-center py-4">
        <img 
          src={quizMeLogo} 
          alt="QuizMe Pro" 
          className="h-12 w-auto"
          data-testid="img-logo-results"
        />
      </div>
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-2xl mx-auto text-center">
          <div className="mb-8">
            <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-primary/10 mb-6">
              <Trophy className="w-12 h-12 text-primary" />
            </div>
          
          <h1
            data-testid="text-winner-title"
            className="font-display text-5xl md:text-6xl font-bold text-foreground mb-4"
          >
            {winners.length > 1 ? "TIE!" : "WINNER!"}
          </h1>

          <div className="space-y-2">
            {winners.map((winner, index) => (
              <h2
                key={winner.id}
                data-testid={`text-winner-${index}`}
                className="font-display text-3xl md:text-4xl font-semibold text-primary"
                style={{
                  animationDelay: `${index * 200}ms`,
                  animation: "fadeIn 0.5s ease-out forwards",
                  opacity: 0,
                }}
              >
                {winner.name}
              </h2>
            ))}
          </div>

          <p className="text-xl text-muted-foreground mt-4">
            {topScore} point{topScore !== 1 ? "s" : ""}
          </p>
        </div>

        {/* AI Post-Game Insights */}
        {postGameInsights && (
          <Card className="p-6 mb-8 bg-primary/5 border-primary/20">
            <h3 className="text-lg font-semibold text-primary mb-3 flex items-center gap-2">
              <Trophy className="w-5 h-5" />
              Game Master's Insights
            </h3>
            <p className="text-foreground leading-relaxed">
              {postGameInsights}
            </p>
          </Card>
        )}

        <Card className="p-6 mb-8">
          <h3 className="text-lg font-semibold text-foreground mb-4">Final Scores</h3>
          <div className="space-y-2">
            {sortedPlayers.map((player, index) => (
              <div
                key={player.id}
                data-testid={`row-final-score-${index}`}
                className={`flex items-center justify-between py-4 ${
                  index < sortedPlayers.length - 1 ? "border-b" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  {getPositionIcon(index)}
                  <div className="text-left">
                    <p className={`font-semibold ${
                      index === 0 ? "text-lg" : "text-base"
                    }`}>
                      {player.name}
                    </p>
                    {winners.some(w => w.id === player.id) && (
                      <Badge variant="secondary" className="mt-1">Winner</Badge>
                    )}
                  </div>
                </div>
                <span
                  data-testid={`text-final-score-${player.id}`}
                  className={`font-bold tabular-nums ${
                    index === 0 ? "text-2xl" : "text-xl"
                  }`}
                >
                  {player.score}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="w-full max-w-4xl p-6 mb-8">
          <h3 className="text-xl font-bold text-center mb-6">Question Review</h3>
          <div className="space-y-6">
            {questions.map((q, idx) => {
              return (
                <div key={q.id} className="space-y-3">
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="font-semibold text-base mb-2">
                      Question {idx + 1}: {q.question}
                    </p>
                    <p className="text-primary font-bold text-lg">
                      Answer: {q.correctAnswer}
                    </p>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pl-4">
                    {players.map((player) => {
                      const playerAnswer = player.answers[q.id];
                      const isCorrect = playerAnswer && playerAnswer.toLowerCase() === q.correctAnswer.toLowerCase();
                      
                      return (
                        <div
                          key={player.id}
                          data-testid={`answer-review-${player.id}-${q.id}`}
                          className="flex items-center gap-2 p-2 rounded"
                        >
                          {isCorrect ? (
                            <Check className="w-5 h-5 text-green-500 shrink-0" data-testid={`check-${player.id}-${q.id}`} />
                          ) : (
                            <X className="w-5 h-5 text-red-500 shrink-0" data-testid={`x-${player.id}-${q.id}`} />
                          )}
                          <span className="text-sm font-medium truncate">{player.name}</span>
                          {playerAnswer && !isCorrect && (
                            <span className="text-xs text-muted-foreground ml-auto">
                              ({playerAnswer})
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Button
          data-testid="button-play-again"
          onClick={onPlayAgain}
          size="lg"
          className="px-12 py-6 text-lg font-semibold uppercase tracking-wide"
          disabled={isLoadingNewGame}
        >
          {isLoadingNewGame ? (
            <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              We are getting things ready...
            </>
          ) : (
            "Play Again"
          )}
        </Button>

        <style>{`
          @keyframes fadeIn {
            from {
              opacity: 0;
              transform: translateY(-10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
        `}</style>
        </div>
      </div>
    </div>
  );
}
