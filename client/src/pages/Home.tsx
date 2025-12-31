import { useEffect, useState, useRef } from "react";
import { Lobby } from "@/components/Lobby";
import { TopicReveal } from "@/components/TopicReveal";
import { Countdown } from "@/components/Countdown";
import { Quiz } from "@/components/Quiz";
import { Results } from "@/components/Results";
import { Footer } from "@/components/Footer";
import type { GameState, Player, Question, WSClientMessage, WSServerMessage, AdminSettings } from "@shared/schema";

export default function Home() {
  const [gameState, setGameState] = useState<GameState>({
    phase: "lobby",
    players: [],
    selectedTopics: [],
    questions: [],
    quizStartTime: null,
    countdownStartTime: null,
  });
  
  const [currentPlayerId, setCurrentPlayerId] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answeredQuestions, setAnsweredQuestions] = useState<Set<string>>(new Set());
  const [answerResults, setAnswerResults] = useState<Map<string, { correct: boolean; partial: boolean }>>(new Map());
  const [winners, setWinners] = useState<Player[]>([]);
  const [aiExplanations, setAiExplanations] = useState<Map<string, { explanation: string; correctAnswer: string }>>(new Map());
  const [postGameInsights, setPostGameInsights] = useState<string | null>(null);
  const [isLoadingNewGame, setIsLoadingNewGame] = useState(false);
  const [isPreparingGame, setIsPreparingGame] = useState(false);
  
  const wsRef = useRef<WebSocket | null>(null);
  const currentPlayerIdRef = useRef<string | null>(null);

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("WebSocket connected");
      setIsConnecting(false);
      setError(null);
    };

    ws.onmessage = (event) => {
      const message: WSServerMessage = JSON.parse(event.data);
      console.log("Received message:", message);

      switch (message.type) {
        case "game_state":
          setGameState(message.state);
          // Reset loading state when game transitions from results to another phase
          if (message.state.phase !== "results") {
            setIsLoadingNewGame(false);
          }
          // Reset preparing state when game starts (moves out of lobby)
          if (message.state.phase !== "lobby") {
            setIsPreparingGame(false);
          }
          break;

        case "player_joined":
          // Use ref to avoid stale closure - only set for the first join
          if (!currentPlayerIdRef.current) {
            currentPlayerIdRef.current = message.player.id;
            setCurrentPlayerId(message.player.id);
          }
          break;

        case "topics_selected":
          setGameState((prev) => ({
            ...prev,
            phase: "topic_reveal",
            selectedTopics: message.topics,
          }));
          break;

        case "countdown_start":
          setGameState((prev) => ({
            ...prev,
            phase: "countdown",
            countdownStartTime: message.startTime,
          }));
          break;

        case "quiz_start":
          setGameState((prev) => ({
            ...prev,
            phase: "quiz",
            questions: message.questions as Question[],
            quizStartTime: message.startTime,
          }));
          // Reset ALL game state for new quiz - ensures both players sync properly
          setAnsweredQuestions(new Set());
          setAnswerResults(new Map());
          setAiExplanations(new Map());
          setPostGameInsights(null);
          setWinners([]);
          setIsLoadingNewGame(false);
          setIsPreparingGame(false);
          break;

        case "answer_result":
          // Only mark question as answered for the current player (use ref to avoid stale closure)
          if (message.playerId === currentPlayerIdRef.current) {
            setAnsweredQuestions((prev) => {
              const newSet = new Set(prev);
              newSet.add(message.questionId);
              return newSet;
            });
            setAnswerResults((prev) => {
              const newMap = new Map(prev);
              newMap.set(message.questionId, {
                correct: message.correct,
                partial: message.partialCredit || false,
              });
              return newMap;
            });
            // Store correctAnswer immediately for highlighting (before ai_explanation arrives)
            if (message.correctAnswer) {
              setAiExplanations((prev) => {
                const newMap = new Map(prev);
                const existing = prev.get(message.questionId);
                newMap.set(message.questionId, {
                  explanation: existing?.explanation || "",
                  correctAnswer: message.correctAnswer!,
                });
                return newMap;
              });
            }
          }
          
          // Update scores for all players
          setGameState((prev) => ({
            ...prev,
            players: prev.players.map((p) =>
              p.id === message.playerId ? { ...p, score: message.newScore } : p
            ),
          }));
          break;

        case "game_end":
          setWinners(message.winners);
          setGameState((prev) => ({
            ...prev,
            phase: "results",
            questions: message.questions, // Store questions with correct answers
          }));
          break;

        case "ai_explanation":
          // Store AI-generated explanation for this question
          setAiExplanations((prev) => {
            const newMap = new Map(prev);
            newMap.set(message.questionId, {
              explanation: message.explanation,
              correctAnswer: message.correctAnswer,
            });
            return newMap;
          });
          break;

        case "post_game_insights":
          setPostGameInsights(message.insights);
          break;

        case "admin_settings":
          setGameState((prev) => ({
            ...prev,
            adminSettings: message.settings,
          }));
          break;

        case "game_preparing":
          // Game is preparing - questions are being generated
          setIsPreparingGame(true);
          break;

        case "error":
          setError(message.message);
          setIsConnecting(false);
          break;
      }
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
      setError("Connection error. Please refresh the page.");
      setIsConnecting(false);
    };

    ws.onclose = () => {
      console.log("WebSocket disconnected");
      setIsConnecting(false);
    };

    return () => {
      ws.close();
    };
  }, []); // Empty dependency - only connect once on mount

  const sendMessage = (message: WSClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  };

  const handleJoin = (playerName: string) => {
    setError(null);
    sendMessage({ type: "join", playerName });
  };

  const handleStartGame = () => {
    sendMessage({ type: "start_game" });
  };

  const handleSubmitAnswer = (questionId: string, answer: string) => {
    if (currentPlayerId) {
      sendMessage({
        type: "submit_answer",
        playerId: currentPlayerId,
        questionId,
        answer,
      });
    }
  };

  const handleTypingChange = (questionId: string, isTyping: boolean) => {
    if (currentPlayerId) {
      sendMessage({
        type: "player_typing",
        playerId: currentPlayerId,
        questionId,
        isTyping,
      });
    }
  };

  const handlePlayAgain = () => {
    setIsLoadingNewGame(true);
    setIsPreparingGame(false); // Reset so lobby can show preparing state fresh
    sendMessage({ type: "play_again" });
    setAnsweredQuestions(new Set());
    setAnswerResults(new Map());
    setWinners([]);
  };

  const renderPhase = () => {
    switch (gameState.phase) {
      case "lobby":
        return (
          <Lobby
            players={gameState.players}
            currentPlayerId={currentPlayerId}
            onJoin={handleJoin}
            onStartGame={handleStartGame}
            isConnecting={isConnecting}
            error={error}
            adminSettings={gameState.adminSettings}
            isPreparingGame={isPreparingGame}
          />
        );

      case "topic_reveal":
        return <TopicReveal topics={gameState.selectedTopics} countdownStartTime={gameState.countdownStartTime} />;

      case "countdown":
        // Show topics with countdown timer
        return <TopicReveal topics={gameState.selectedTopics} countdownStartTime={gameState.countdownStartTime} />;

      case "quiz":
        // If player hasn't joined but game is in quiz phase, show a message
        if (!currentPlayerId) {
          return (
            <div className="flex flex-col items-center justify-center min-h-screen p-4">
              <div className="text-center space-y-4">
                <h2 className="text-2xl font-bold text-foreground">Game In Progress</h2>
                <p className="text-muted-foreground">A game is currently in progress. Please wait for it to finish.</p>
              </div>
            </div>
          );
        }
        return gameState.quizStartTime ? (
          <Quiz
            questions={gameState.questions}
            players={gameState.players}
            currentPlayerId={currentPlayerId}
            quizStartTime={gameState.quizStartTime}
            onSubmitAnswer={handleSubmitAnswer}
            onTypingChange={handleTypingChange}
            answeredQuestions={answeredQuestions}
            answerResults={answerResults}
            aiExplanations={aiExplanations}
          />
        ) : null;

      case "results":
        // If player hasn't joined but game is in results phase, still show results as spectator
        return (
          <Results
            players={gameState.players}
            winners={winners}
            questions={gameState.questions}
            onPlayAgain={currentPlayerId ? handlePlayAgain : undefined}
            postGameInsights={postGameInsights}
            isLoadingNewGame={isLoadingNewGame}
          />
        );

      default:
        return null;
    }
  };

  // Scroll to top when transitioning to results phase
  useEffect(() => {
    if (gameState.phase === "results") {
      const scrollContainer = document.getElementById("main-content");
      if (scrollContainer) {
        scrollContainer.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  }, [gameState.phase]);

  return (
    <div className="antialiased h-[100dvh] flex flex-col overflow-hidden">
      <div id="main-content" className="flex-1 min-h-0 overflow-auto">{renderPhase()}</div>
      <Footer />
    </div>
  );
}
