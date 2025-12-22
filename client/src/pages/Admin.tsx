import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Settings, Users, Globe, BookOpen, Loader2, RefreshCw, Lock, LogOut, Monitor, CheckCircle2, XCircle, Circle, Trophy, Medal, Award } from "lucide-react";
import type { AdminSettings, Question, Player, GamePhase, WSServerMessage } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Footer } from "@/components/Footer";
import quizmeLogo from "@assets/QM-pro_1766377683526.png";

// Typing indicator animation
function TypingIndicator() {
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
      <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
      <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
    </span>
  );
}

// Player answer state for tracking
interface PlayerAnswerState {
  playerId: string;
  playerName: string;
  answer?: string;
  isTyping: boolean;
  isCorrect?: boolean;
  isPartial?: boolean;
}

// Live Game Monitor Component
function LiveGameMonitor({
  questions,
  players,
  phase,
  typingStates,
  playerAnswers,
  winners,
}: {
  questions: Question[];
  players: Player[];
  phase: GamePhase;
  typingStates: Map<string, { playerId: string; playerName: string; questionId: string }>;
  playerAnswers: Map<string, PlayerAnswerState[]>;
  winners: Player[];
}) {
  if (phase === "lobby") {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Monitor className="h-5 w-5" />
            Live Game Monitor
          </CardTitle>
          <CardDescription>
            The game hasn't started yet. Waiting for players to join...
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center text-muted-foreground py-8">
            <Monitor className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>Questions and player activity will appear here during the quiz.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Helper function for position icons
  const getPositionIcon = (index: number) => {
    switch (index) {
      case 0:
        return <Trophy className="w-5 h-5 text-yellow-500" />;
      case 1:
        return <Medal className="w-5 h-5 text-gray-400" />;
      case 2:
        return <Award className="w-5 h-5 text-orange-600" />;
      default:
        return null;
    }
  };

  // Sort players by score for the scoreboard
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);
  const topScore = sortedPlayers[0]?.score || 0;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <Monitor className="h-5 w-5" />
          Live Game Monitor
          <Badge variant={phase === "quiz" ? "default" : phase === "results" ? "secondary" : "outline"} className="ml-2">
            {phase === "quiz" ? "LIVE" : phase === "results" ? "FINISHED" : phase.toUpperCase()}
          </Badge>
        </CardTitle>
        <CardDescription>
          {phase === "results" ? "Game complete - final results" : "Real-time view of questions and player responses"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Winner Display - shown when phase is results */}
        {phase === "results" && winners.length > 0 && (
          <div className="p-6 rounded-lg bg-primary/10 border border-primary/20 text-center mb-4" data-testid="admin-winner-display">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/20 mb-4">
              <Trophy className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-2xl font-bold text-foreground mb-2" data-testid="admin-winner-title">
              {winners.length > 1 ? "TIE!" : "WINNER!"}
            </h2>
            <div className="space-y-1">
              {winners.map((winner, index) => (
                <p key={winner.id} className="text-xl font-semibold text-primary" data-testid={`admin-winner-name-${index}`}>
                  {winner.name}
                </p>
              ))}
            </div>
            <p className="text-muted-foreground mt-2">
              {topScore} point{topScore !== 1 ? "s" : ""}
            </p>
          </div>
        )}

        {/* Final Scoreboard - shown when phase is results */}
        {phase === "results" && sortedPlayers.length > 0 && (
          <div className="p-4 rounded-lg border bg-muted/30 mb-4" data-testid="admin-final-scoreboard">
            <h3 className="text-lg font-semibold mb-3">Final Scoreboard</h3>
            <div className="space-y-2">
              {sortedPlayers.map((player, index) => (
                <div
                  key={player.id}
                  className={`flex items-center justify-between py-2 px-3 rounded ${
                    winners.some(w => w.id === player.id) ? "bg-primary/10" : ""
                  }`}
                  data-testid={`admin-scoreboard-row-${index}`}
                >
                  <div className="flex items-center gap-2">
                    {getPositionIcon(index)}
                    <span className="font-medium">{player.name}</span>
                    {winners.some(w => w.id === player.id) && (
                      <Badge variant="secondary" className="text-xs">Winner</Badge>
                    )}
                  </div>
                  <span className="font-bold tabular-nums">{player.score}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {questions.length === 0 ? (
          <div className="text-center text-muted-foreground py-4">
            Loading questions...
          </div>
        ) : (
          questions.map((question, index) => {
            const answersForQuestion = playerAnswers.get(question.id) || [];
            const typingForQuestion = Array.from(typingStates.values()).filter(
              t => t.questionId === question.id
            );

            return (
              <div
                key={question.id}
                className="p-4 rounded-lg border bg-muted/30"
                data-testid={`question-monitor-${index}`}
              >
                <div className="flex items-start gap-3 mb-3">
                  <span className="flex-shrink-0 w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold">
                    {index + 1}
                  </span>
                  <div className="flex-1">
                    <p className="font-medium">{question.question}</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Answer: <span className="font-mono text-foreground">{question.correctAnswer}</span>
                    </p>
                  </div>
                </div>

                {/* Player responses */}
                <div className="ml-10 space-y-2">
                  {players.map(player => {
                    const playerAnswer = answersForQuestion.find(a => a.playerId === player.id);
                    const isTyping = typingForQuestion.some(t => t.playerId === player.id);

                    return (
                      <div
                        key={player.id}
                        className="flex items-center gap-2 text-sm"
                        data-testid={`player-answer-${player.id}-${question.id}`}
                      >
                        <span className="font-medium w-24 truncate">{player.name}:</span>
                        
                        {isTyping && !playerAnswer?.answer ? (
                          <span className="flex items-center gap-2 text-muted-foreground">
                            <TypingIndicator />
                            <span className="text-xs">typing...</span>
                          </span>
                        ) : playerAnswer?.answer ? (
                          <span className="flex items-center gap-2">
                            {playerAnswer.isCorrect ? (
                              <CheckCircle2 className="h-4 w-4 text-green-500" />
                            ) : playerAnswer.isPartial ? (
                              <Circle className="h-4 w-4 text-yellow-500 fill-yellow-500/30" />
                            ) : (
                              <XCircle className="h-4 w-4 text-red-500" />
                            )}
                            <span className={
                              playerAnswer.isCorrect 
                                ? "text-green-600 dark:text-green-400" 
                                : playerAnswer.isPartial
                                ? "text-yellow-600 dark:text-yellow-400"
                                : "text-red-600 dark:text-red-400"
                            }>
                              "{playerAnswer.answer}"
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground italic">waiting...</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

const loginFormSchema = z.object({
  username: z.string().email("Please enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormData = z.infer<typeof loginFormSchema>;

const adminSettingsFormSchema = z.object({
  gameMode: z.enum(["general_knowledge", "screen_scrape"]),
  minPlayers: z.coerce.number().min(1).max(10),
  maxPlayers: z.coerce.number().min(1).max(20),
  questionCount: z.coerce.number().min(5).max(15),
  scrapeUrl: z.string().url().optional().or(z.literal("")),
  scrapeCompanyName: z.string().optional(),
}).refine((data) => data.minPlayers <= data.maxPlayers, {
  message: "Minimum players cannot exceed maximum players",
  path: ["minPlayers"],
});

type AdminSettingsFormData = z.infer<typeof adminSettingsFormSchema>;

function LoginForm({ onLogin }: { onLogin: () => void }) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  
  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true);
    try {
      const response = await apiRequest("POST", "/api/admin/login", data);
      const result = await response.json();
      
      if (result.success) {
        sessionStorage.setItem("adminToken", result.token);
        toast({
          title: "Login Successful",
          description: "Welcome to the Admin Console",
        });
        onLogin();
      }
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Invalid credentials";
      toast({
        title: "Login Failed",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex flex-col items-center mb-4">
            <img 
              src={quizmeLogo} 
              alt="QuizMe" 
              className="w-36 h-auto mb-2"
              data-testid="img-admin-logo"
            />
            <Lock className="h-4 w-4 text-muted-foreground" />
          </div>
          <CardTitle className="text-2xl font-bold font-['Space_Grotesk']">Admin Login</CardTitle>
          <CardDescription>Enter your credentials to access the admin console</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="username"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="admin@example.com"
                        {...field}
                        data-testid="input-admin-email"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        placeholder="Enter your password"
                        {...field}
                        data-testid="input-admin-password"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button
                type="submit"
                className="w-full"
                disabled={isLoading}
                data-testid="button-admin-login"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Logging in...
                  </>
                ) : (
                  "Login"
                )}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}

type ScrapeCheckStatus = "idle" | "loading" | "allowed" | "blocked";

function AdminConsole({ onLogout }: { onLogout: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const wsRef = useRef<WebSocket | null>(null);
  
  // Live game monitoring state
  const [gamePhase, setGamePhase] = useState<GamePhase>("lobby");
  const [gameQuestions, setGameQuestions] = useState<Question[]>([]);
  const [gamePlayers, setGamePlayers] = useState<Player[]>([]);
  const [typingStates, setTypingStates] = useState<Map<string, { playerId: string; playerName: string; questionId: string }>>(new Map());
  const [playerAnswers, setPlayerAnswers] = useState<Map<string, PlayerAnswerState[]>>(new Map());
  const [wsConnected, setWsConnected] = useState(false);
  const [gameWinners, setGameWinners] = useState<Player[]>([]);
  
  // Scrape URL validation state
  const [scrapeCheckStatus, setScrapeCheckStatus] = useState<ScrapeCheckStatus>("idle");
  const [scrapeCheckReason, setScrapeCheckReason] = useState<string>("");
  const scrapeCheckTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const { data: settings, isLoading, refetch } = useQuery<AdminSettings>({
    queryKey: ["/api/admin/settings"],
  });

  const { data: status, refetch: refetchStatus } = useQuery<{
    phase: string;
    playerCount: number;
    settings: AdminSettings;
  }>({
    queryKey: ["/api/admin/status"],
    refetchInterval: 5000,
  });

  // WebSocket connection for live game monitoring
  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    
    ws.onopen = () => {
      console.log("[Admin] WebSocket connected");
      setWsConnected(true);
      // Subscribe to admin updates
      ws.send(JSON.stringify({ type: "admin_subscribe" }));
    };
    
    ws.onmessage = (event) => {
      try {
        const message: WSServerMessage = JSON.parse(event.data);
        
        switch (message.type) {
          case "admin_game_monitor":
            setGameQuestions(message.questions);
            setGamePlayers(message.players);
            setGamePhase(message.phase);
            break;
            
          case "game_state":
            setGamePhase(message.state.phase);
            setGamePlayers(message.state.players);
            if (message.state.questions.length > 0) {
              setGameQuestions(message.state.questions);
            }
            // Reset typing, answers, and winners on new game
            if (message.state.phase === "lobby") {
              setTypingStates(new Map());
              setPlayerAnswers(new Map());
              setGameWinners([]);
            }
            break;
            
          case "player_typing_update":
            setTypingStates(prev => {
              const next = new Map(prev);
              const key = `${message.playerId}-${message.questionId}`;
              if (message.isTyping) {
                next.set(key, {
                  playerId: message.playerId,
                  playerName: message.playerName,
                  questionId: message.questionId,
                });
              } else {
                next.delete(key);
              }
              return next;
            });
            break;
            
          case "player_answer_update":
            setPlayerAnswers(prev => {
              const next = new Map(prev);
              const existing = next.get(message.questionId) || [];
              // Remove any previous answer from this player for this question
              const filtered = existing.filter(a => a.playerId !== message.playerId);
              filtered.push({
                playerId: message.playerId,
                playerName: message.playerName,
                answer: message.answer,
                isTyping: false,
                isCorrect: message.isCorrect,
                isPartial: message.isPartial,
              });
              next.set(message.questionId, filtered);
              return next;
            });
            // Clear typing state when answer is submitted
            setTypingStates(prev => {
              const next = new Map(prev);
              const key = `${message.playerId}-${message.questionId}`;
              next.delete(key);
              return next;
            });
            break;
            
          case "quiz_start":
            // Update questions (without correct answers initially)
            setGameQuestions(message.questions.map(q => ({ ...q, correctAnswer: "" })));
            break;
            
          case "game_end":
            // Capture winners and update questions with correct answers
            setGameWinners(message.winners);
            setGameQuestions(message.questions);
            setGamePhase("results");
            break;
        }
      } catch (error) {
        console.error("[Admin] Failed to parse WebSocket message:", error);
      }
    };
    
    ws.onclose = () => {
      console.log("[Admin] WebSocket disconnected");
      setWsConnected(false);
    };
    
    ws.onerror = (error) => {
      console.error("[Admin] WebSocket error:", error);
    };
    
    return () => {
      ws.close();
    };
  }, []);

  const form = useForm<AdminSettingsFormData>({
    resolver: zodResolver(adminSettingsFormSchema),
    defaultValues: {
      gameMode: "general_knowledge",
      minPlayers: 2,
      maxPlayers: 2,
      questionCount: 5,
      scrapeUrl: "",
      scrapeCompanyName: "",
    },
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        gameMode: settings.gameMode,
        minPlayers: settings.minPlayers,
        maxPlayers: settings.maxPlayers,
        questionCount: settings.questionCount || 5,
        scrapeUrl: settings.scrapeUrl || "",
        scrapeCompanyName: settings.scrapeCompanyName || "",
      });
    }
  }, [settings, form]);

  const updateMutation = useMutation({
    mutationFn: async (data: AdminSettingsFormData) => {
      const payload: Partial<AdminSettings> = {
        gameMode: data.gameMode,
        minPlayers: data.minPlayers,
        maxPlayers: data.maxPlayers,
        questionCount: data.questionCount,
      };
      
      if (data.gameMode === "screen_scrape") {
        payload.scrapeUrl = data.scrapeUrl || undefined;
        payload.scrapeCompanyName = data.scrapeCompanyName || undefined;
      }
      
      return apiRequest("PUT", "/api/admin/settings", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/status"] });
      toast({
        title: "Settings Updated",
        description: "Game settings have been saved and broadcast to all players.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update settings",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: AdminSettingsFormData) => {
    updateMutation.mutate(data);
  };

  // Reset game mutation - disconnects all players and clears lobby
  const resetGameMutation = useMutation({
    mutationFn: async () => {
      const token = sessionStorage.getItem("adminToken");
      const response = await fetch("/api/admin/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token || ""}`,
        },
        body: JSON.stringify({}),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Reset failed with status ${response.status}`);
      }
      
      return response.json();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/status"] });
      toast({
        title: "Game Reset",
        description: result.message || "All players have been disconnected.",
      });
      // Clear local state
      setGamePhase("lobby");
      setGamePlayers([]);
      setGameQuestions([]);
      setTypingStates(new Map());
      setPlayerAnswers(new Map());
      setGameWinners([]);
    },
    onError: (error: Error) => {
      toast({
        title: "Reset Failed",
        description: error.message || "Failed to reset game",
        variant: "destructive",
      });
    },
  });

  const gameMode = form.watch("gameMode");
  const scrapeUrl = form.watch("scrapeUrl");

  // Check URL accessibility when it changes (debounced)
  const checkScrapeUrl = useCallback(async (url: string) => {
    if (!url || url.trim() === "") {
      setScrapeCheckStatus("idle");
      setScrapeCheckReason("");
      return;
    }
    
    // Validate URL format first
    try {
      new URL(url);
    } catch {
      setScrapeCheckStatus("blocked");
      setScrapeCheckReason("Invalid URL format");
      return;
    }
    
    setScrapeCheckStatus("loading");
    
    try {
      const response = await fetch("/api/admin/scrape-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      
      const result = await response.json();
      
      if (result.status === "allowed") {
        setScrapeCheckStatus("allowed");
        setScrapeCheckReason("");
      } else {
        setScrapeCheckStatus("blocked");
        setScrapeCheckReason(result.reason || "Website does not allow screen scrape requests");
      }
    } catch (error) {
      setScrapeCheckStatus("blocked");
      setScrapeCheckReason("Failed to check website access");
    }
  }, []);

  // Debounced URL check effect
  useEffect(() => {
    if (gameMode !== "screen_scrape") {
      setScrapeCheckStatus("idle");
      return;
    }
    
    // Clear any pending timeout
    if (scrapeCheckTimeoutRef.current) {
      clearTimeout(scrapeCheckTimeoutRef.current);
    }
    
    // Debounce the check (500ms after typing stops)
    scrapeCheckTimeoutRef.current = setTimeout(() => {
      checkScrapeUrl(scrapeUrl || "");
    }, 500);
    
    return () => {
      if (scrapeCheckTimeoutRef.current) {
        clearTimeout(scrapeCheckTimeoutRef.current);
      }
    };
  }, [scrapeUrl, gameMode, checkScrapeUrl]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img 
              src={quizmeLogo} 
              alt="QuizMe" 
              className="w-28 h-auto hidden sm:block"
              data-testid="img-console-logo"
            />
            <div>
              <h1 className="text-3xl font-bold tracking-tight font-['Space_Grotesk'] flex items-center gap-2">
                Admin Console
                <Lock className="h-5 w-5 text-muted-foreground" />
              </h1>
              <p className="text-muted-foreground">Configure game settings for all players</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                refetch();
                refetchStatus();
              }}
              data-testid="button-refresh"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onLogout}
              data-testid="button-logout"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>

        {status && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Settings className="h-5 w-5" />
                Game Status
                {wsConnected && (
                  <Badge variant="outline" className="ml-2 text-green-600 border-green-600">
                    <span className="w-2 h-2 bg-green-500 rounded-full mr-1.5 animate-pulse" />
                    Live
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-2xl font-bold">{status.phase}</p>
                  <p className="text-sm text-muted-foreground">Current Phase</p>
                </div>
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-2xl font-bold">{status.playerCount}</p>
                  <p className="text-sm text-muted-foreground">Players Connected</p>
                </div>
                <div className="p-4 rounded-lg bg-muted">
                  <p className="text-2xl font-bold capitalize">{status.settings.gameMode === "screen_scrape" ? "Company IQ" : "General Knowledge"}</p>
                  <p className="text-sm text-muted-foreground">Game Mode</p>
                </div>
              </div>
              
              {/* Reset Game Button */}
              {status.playerCount > 0 && (
                <div className="mt-4 pt-4 border-t">
                  <Button
                    variant="destructive"
                    onClick={() => resetGameMutation.mutate()}
                    disabled={resetGameMutation.isPending}
                    className="w-full"
                    data-testid="button-reset-game"
                  >
                    {resetGameMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Resetting...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Reset Game & Disconnect All Players
                      </>
                    )}
                  </Button>
                  <p className="text-xs text-muted-foreground text-center mt-2">
                    This will disconnect all {status.playerCount} player{status.playerCount !== 1 ? 's' : ''} and reset the game to lobby
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Live Game Monitor */}
        <LiveGameMonitor
          questions={gameQuestions}
          players={gamePlayers}
          phase={gamePhase}
          typingStates={typingStates}
          playerAnswers={playerAnswers}
          winners={gameWinners}
        />

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Player Settings
                </CardTitle>
                <CardDescription>
                  Configure how many players can join the game
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="minPlayers"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Minimum Players</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={1}
                            max={10}
                            {...field}
                            data-testid="input-min-players"
                          />
                        </FormControl>
                        <FormDescription>Game starts when this many players join</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="maxPlayers"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Maximum Players</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={1}
                            max={20}
                            {...field}
                            data-testid="input-max-players"
                          />
                        </FormControl>
                        <FormDescription>No more players can join after this</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="questionCount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Number of Questions</FormLabel>
                      <FormControl>
                        <div className="flex items-center gap-4">
                          <Input
                            type="number"
                            min={5}
                            max={15}
                            className="w-24"
                            {...field}
                            data-testid="input-question-count"
                          />
                          <span className="text-sm text-muted-foreground">
                            (5-15 questions per game)
                          </span>
                        </div>
                      </FormControl>
                      <FormDescription>
                        75% will be multiple choice, 25% will be text-based
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />
                  Game Mode
                </CardTitle>
                <CardDescription>
                  Choose how questions are generated
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <FormField
                  control={form.control}
                  name="gameMode"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <RadioGroup
                          onValueChange={field.onChange}
                          value={field.value}
                          className="grid grid-cols-1 gap-4"
                        >
                          <div className="flex items-start space-x-3 p-4 rounded-lg border hover-elevate cursor-pointer">
                            <RadioGroupItem value="general_knowledge" id="general_knowledge" data-testid="radio-general-knowledge" />
                            <div className="flex-1">
                              <Label htmlFor="general_knowledge" className="text-base font-medium cursor-pointer">
                                General Knowledge
                              </Label>
                              <p className="text-sm text-muted-foreground mt-1">
                                Questions from various topics including Current News, Sports, Entertainment, History, and Science.
                              </p>
                            </div>
                          </div>
                          <div className="flex items-start space-x-3 p-4 rounded-lg border hover-elevate cursor-pointer">
                            <RadioGroupItem value="screen_scrape" id="screen_scrape" data-testid="radio-screen-scrape" />
                            <div className="flex-1">
                              <Label htmlFor="screen_scrape" className="text-base font-medium cursor-pointer flex items-center gap-2">
                                <Globe className="h-4 w-4" />
                                Company IQ
                              </Label>
                              <p className="text-sm text-muted-foreground mt-1">
                                Generate questions from your company website. Perfect for corporate training, team building, and testing company knowledge.
                              </p>
                            </div>
                          </div>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {gameMode === "screen_scrape" && (
                  <div className="space-y-4 pt-4 border-t">
                    <FormField
                      control={form.control}
                      name="scrapeUrl"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Website URL</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input
                                type="url"
                                placeholder="https://example.com/about"
                                {...field}
                                data-testid="input-scrape-url"
                                className="pr-10"
                              />
                              {scrapeCheckStatus !== "idle" && (
                                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                  {scrapeCheckStatus === "loading" && (
                                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" data-testid="scrape-check-loading" />
                                  )}
                                  {scrapeCheckStatus === "allowed" && (
                                    <CheckCircle2 className="h-4 w-4 text-green-500" data-testid="scrape-check-allowed" />
                                  )}
                                  {scrapeCheckStatus === "blocked" && (
                                    <XCircle className="h-4 w-4 text-red-500" data-testid="scrape-check-blocked" />
                                  )}
                                </div>
                              )}
                            </div>
                          </FormControl>
                          {scrapeCheckStatus === "allowed" && (
                            <p className="text-sm text-green-600 dark:text-green-400 flex items-center gap-1.5 mt-1">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Website allows screen scrape requests
                            </p>
                          )}
                          {scrapeCheckStatus === "blocked" && (
                            <p className="text-sm text-red-600 dark:text-red-400 flex items-center gap-1.5 mt-1">
                              <XCircle className="h-3.5 w-3.5" />
                              {scrapeCheckReason || "This website does not allow screen scrape requests"}
                            </p>
                          )}
                          {scrapeCheckStatus === "idle" && (
                            <FormDescription>
                              Enter the URL of the website to generate questions from
                            </FormDescription>
                          )}
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="scrapeCompanyName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Company/Topic Name (Optional)</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g., Acme Corporation"
                              {...field}
                              data-testid="input-company-name"
                            />
                          </FormControl>
                          <FormDescription>
                            Helps generate better questions by providing context
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex justify-end gap-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => form.reset()}
                data-testid="button-reset"
              >
                Reset
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending}
                data-testid="button-save-settings"
              >
                {updateMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Settings"
                )}
              </Button>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
}

export default function Admin() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("adminToken");
    if (token) {
      setIsAuthenticated(true);
    }
  }, []);

  const handleLogin = () => {
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("adminToken");
    setIsAuthenticated(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <div className="flex-1">
        {!isAuthenticated ? (
          <LoginForm onLogin={handleLogin} />
        ) : (
          <AdminConsole onLogout={handleLogout} />
        )}
      </div>
      <Footer />
    </div>
  );
}
