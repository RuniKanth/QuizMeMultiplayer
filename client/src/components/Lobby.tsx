import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Users, Loader2, Settings } from "lucide-react";
import type { Player, AdminSettings } from "@shared/schema";
import quizMeLogo from "@assets/QuizMe_LOGO_1766369338050.png";

interface LobbyProps {
  players: Player[];
  currentPlayerId: string | null;
  onJoin: (name: string) => void;
  onStartGame: () => void;
  isConnecting: boolean;
  error: string | null;
  adminSettings?: AdminSettings;
}

export function Lobby({ players, currentPlayerId, onJoin, onStartGame, isConnecting, error, adminSettings }: LobbyProps) {
  const [playerName, setPlayerName] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  
  const minPlayers = adminSettings?.minPlayers ?? 2;
  const maxPlayers = adminSettings?.maxPlayers ?? 4;
  const gameMode = adminSettings?.gameMode ?? "general_knowledge";
  
  const hasJoined = currentPlayerId !== null;
  const canStartGame = players.length >= minPlayers && players.length <= maxPlayers && hasJoined;
  const isFull = players.length >= maxPlayers;

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (playerName.trim() && !isJoining) {
      setIsJoining(true);
      onJoin(playerName.trim());
    }
  };

  return (
    <div className="bg-background py-8 px-4">
      <div className="w-full max-w-6xl mx-auto">
        <div className="absolute top-4 right-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.open("/admin", "_blank")}
            data-testid="button-admin"
          >
            <Settings className="h-4 w-4 mr-2" />
            Admin
          </Button>
        </div>

        <div className="text-center mb-6">
          <img 
            src={quizMeLogo} 
            alt="QuizMe - Where Teams Get Smarter Together" 
            className="mx-auto h-32 md:h-40 w-auto mb-2"
            data-testid="img-logo"
          />
          <p className="text-muted-foreground text-xs md:text-sm">
            Real-time multiplayer trivia game powered by AI
          </p>
          
          <p className="text-muted-foreground text-xs mt-1" data-testid="text-game-mode">
            {gameMode === "screen_scrape" ? (
              <>You are playing a custom game with questions from {adminSettings?.scrapeCompanyName || "a custom source"}</>
            ) : (
              <>You are playing in General Knowledge mode</>
            )}
          </p>
        </div>

        {!hasJoined ? (
          <Card className="max-w-md mx-auto p-6">
            <div className="mb-4 text-center">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 mb-3">
                <Users className="w-6 h-6 text-primary" />
              </div>
              <h2 className="text-xl font-semibold text-foreground mb-1">Join the Game</h2>
              <p className="text-sm text-muted-foreground">
                {isFull 
                  ? `Maximum capacity reached (${maxPlayers}/${maxPlayers} players)` 
                  : `${players.length}/${maxPlayers} players waiting`}
              </p>
            </div>

            <form onSubmit={handleJoin} className="space-y-3">
              <div>
                <Input
                  data-testid="input-player-name"
                  type="text"
                  placeholder="Enter your name"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="h-11 text-lg"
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
                className="w-full h-10 text-sm font-semibold uppercase tracking-wide"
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
                        {players.length === 1 ? "Waiting for another player..." : "Ready!"}
                      </p>
                    </div>
                    {player.id === currentPlayerId && (
                      <Badge variant="secondary" className="ml-4">You</Badge>
                    )}
                  </div>
                </Card>
              ))}
              
              {/* Empty slots */}
              {Array.from({ length: Math.min(maxPlayers, 8) - players.length }).map((_, i) => (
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

            <div className="text-center">
              <p className="text-sm text-muted-foreground">
                {players.length < minPlayers 
                  ? `Need at least ${minPlayers} players to start...` 
                  : players.length >= maxPlayers 
                    ? "All players ready! Starting soon..." 
                    : "More players can join..."}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
