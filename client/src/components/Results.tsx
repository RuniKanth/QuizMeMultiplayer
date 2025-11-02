import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Trophy, Medal, Award } from "lucide-react";
import type { Player } from "@shared/schema";

interface ResultsProps {
  players: Player[];
  winners: Player[];
  questions: Array<{ id: string; question: string; correctAnswer: string }>;
  onPlayAgain: () => void;
}

export function Results({ players, winners, questions, onPlayAgain }: ResultsProps) {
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
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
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

        <Card className="w-full max-w-3xl p-6 space-y-4">
          <h3 className="text-xl font-bold text-center mb-4">Correct Answers</h3>
          <div className="space-y-3">
            {questions.map((q, idx) => (
              <div key={q.id} className="p-3 rounded-lg bg-card/50 border border-border">
                <p className="font-medium text-sm mb-1">
                  Q{idx + 1}: {q.question}
                </p>
                <p className="text-primary font-bold">
                  Answer: {q.correctAnswer}
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Button
          data-testid="button-play-again"
          onClick={onPlayAgain}
          size="lg"
          className="px-12 py-6 text-lg font-semibold uppercase tracking-wide"
        >
          Play Again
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
  );
}
