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
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top bar with Admin button */}
      <div className="flex items-center justify-end p-3 md:p-4">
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

      {/* Main content - centered vertically */}
      <div className="flex-1 flex flex-col justify-center px-4 pb-6">
        <div className="w-full max-w-6xl mx-auto">
          {/* Logo and tagline */}
          <div className="text-center mb-4">
            <img 
              src={quizMeLogo} 
              alt="QuizMe - Where Teams Get Smarter Together" 
              className="mx-auto w-36 md:w-48 lg:w-56 h-auto"
              data-testid="img-logo"
            />
            <p className="text-muted-foreground text-xs mt-1" data-testid="text-game-mode">
              {gameMode === "screen_scrape" ? (
                <>Custom game from {adminSettings?.scrapeCompanyName || "a custom source"}</>
              ) : (
                <>General Knowledge mode</>
              )}
            </p>
          </div>

          {!hasJoined ? (
            <Card className="max-w-sm mx-auto p-5">
              <div className="mb-3 text-center">
                <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-primary/10 mb-2">
                  <Users className="w-5 h-5 text-primary" />
                </div>
                <h2 className="text-lg font-semibold text-foreground">Join the Game</h2>
                <p className="text-xs text-muted-foreground">
                  {isFull 
                    ? `Maximum capacity reached (${maxPlayers}/${maxPlayers})` 
                    : `${players.length}/${maxPlayers} players waiting`}
                </p>
              </div>

              <form onSubmit={handleJoin} className="space-y-3">
                <Input
                  data-testid="input-player-name"
                  type="text"
                  placeholder="Enter your name"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="h-10"
                  maxLength={50}
                  disabled={isFull || isConnecting || isJoining}
                  autoFocus
                />

                {error && (
                  <div className="text-xs text-destructive text-center p-2 bg-destructive/10 rounded-lg">
                    {error}
                  </div>
                )}

                <Button
                  data-testid="button-join-game"
                  type="submit"
                  className="w-full h-9 text-sm font-semibold uppercase tracking-wide"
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
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[50vh] overflow-auto">
                {players.map((player) => (
                  <Card
                    key={player.id}
                    data-testid={`card-player-${player.id}`}
                    className="p-4 border-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-semibold text-foreground">
                          {player.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {players.length === 1 ? "Waiting for another player..." : "Ready!"}
                        </p>
                      </div>
                      {player.id === currentPlayerId && (
                        <Badge variant="secondary">You</Badge>
                      )}
                    </div>
                  </Card>
                ))}
                
                {/* Empty slots */}
                {Array.from({ length: Math.min(maxPlayers, 8) - players.length }).map((_, i) => (
                  <Card
                    key={`empty-${i}`}
                    className="p-4 border-2 border-dashed opacity-50"
                  >
                    <div className="text-center">
                      <Users className="w-6 h-6 mx-auto mb-1 text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">Waiting for player...</p>
                    </div>
                  </Card>
                ))}
              </div>

              <div className="text-center">
                <p className="text-xs text-muted-foreground">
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
    </div>
  );
}
