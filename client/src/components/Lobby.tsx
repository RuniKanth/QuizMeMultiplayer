import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Users, Loader2 } from "lucide-react";
import type { Player } from "@shared/schema";

interface LobbyProps {
  players: Player[];
  currentPlayerId: string | null;
  onJoin: (name: string) => void;
  onStartGame: () => void;
  isConnecting: boolean;
  error: string | null;
}

export function Lobby({ players, currentPlayerId, onJoin, onStartGame, isConnecting, error }: LobbyProps) {
  const [playerName, setPlayerName] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  
  const hasJoined = currentPlayerId !== null;
  const canStartGame = players.length >= 2 && players.length <= 4 && hasJoined;
  const isFull = players.length >= 4;

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (playerName.trim() && !isJoining) {
      setIsJoining(true);
      onJoin(playerName.trim());
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-6xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="font-display text-5xl md:text-6xl font-bold text-foreground mb-4">
            QuizMe
          </h1>
          <p className="text-muted-foreground text-base md:text-lg">
            Real-time multiplayer quiz game powered by AI
          </p>
        </div>

        {!hasJoined ? (
          <Card className="max-w-md mx-auto p-8">
            <div className="mb-6 text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
                <Users className="w-8 h-8 text-primary" />
              </div>
              <h2 className="text-2xl font-semibold text-foreground mb-2">Join the Game</h2>
              <p className="text-sm text-muted-foreground">
                {isFull 
                  ? "Maximum capacity reached (4/4 players)" 
                  : `${players.length}/4 players waiting`}
              </p>
            </div>

            <form onSubmit={handleJoin} className="space-y-4">
              <div>
                <Input
                  data-testid="input-player-name"
                  type="text"
                  placeholder="Enter your name"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="h-14 text-xl"
                  maxLength={50}
                  disabled={isFull || isConnecting || isJoining}
                  autoFocus
                />
              </div>

              {error && (
                <div className="text-sm text-destructive text-center p-2 bg-destructive/10 rounded-lg">
                  {error}
                </div>
              )}

              <Button
                data-testid="button-join-game"
                type="submit"
                className="w-full h-12 text-base font-semibold uppercase tracking-wide"
                disabled={!playerName.trim() || isFull || isConnecting || isJoining}
              >
                {isConnecting || isJoining ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Joining...
                  </>
                ) : isFull ? (
                  "Maximum Reached"
                ) : (
                  "Join Game"
                )}
              </Button>
            </form>
          </Card>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {players.map((player) => (
                <Card
                  key={player.id}
                  data-testid={`card-player-${player.id}`}
                  className="p-6 border-2"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xl font-semibold text-foreground">
                        {player.name}
                      </h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        Waiting...
                      </p>
                    </div>
                    {player.id === currentPlayerId && (
                      <Badge variant="secondary" className="ml-4">You</Badge>
                    )}
                  </div>
                </Card>
              ))}
              
              {/* Empty slots */}
              {Array.from({ length: 4 - players.length }).map((_, i) => (
                <Card
                  key={`empty-${i}`}
                  className="p-6 border-2 border-dashed opacity-50"
                >
                  <div className="text-center">
                    <Users className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Waiting for player...</p>
                  </div>
                </Card>
              ))}
            </div>

            {canStartGame && (
              <div className="text-center">
                <Button
                  data-testid="button-start-game"
                  onClick={onStartGame}
                  size="lg"
                  className="px-12 py-6 text-lg font-semibold uppercase tracking-wide"
                >
                  Start Game
                </Button>
                <p className="text-sm text-muted-foreground mt-4">
                  {players.length === 4 ? "All players ready!" : "More players can join before starting"}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
