import { useEffect, useState, useRef } from "react";
import { Lobby } from "@/components/Lobby";
import { TopicReveal } from "@/components/TopicReveal";
import { Countdown } from "@/components/Countdown";
import { Quiz } from "@/components/Quiz";
import { Results } from "@/components/Results";
import type { GameState, Player, Question, WSClientMessage, WSServerMessage } from "@shared/schema";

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
  const [answerResults, setAnswerResults] = useState<Map<string, boolean>>(new Map());
  const [winners, setWinners] = useState<Player[]>([]);
  
  const wsRef = useRef<WebSocket | null>(null);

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
          break;

        case "player_joined":
          if (!currentPlayerId) {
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
          setAnsweredQuestions(new Set());
          setAnswerResults(new Map());
          break;

        case "answer_result":
          // Only mark question as answered for the current player
          if (message.playerId === currentPlayerId) {
            setAnsweredQuestions((prev) => {
              const newSet = new Set(prev);
              newSet.add(message.questionId);
              return newSet;
            });
            setAnswerResults((prev) => {
              const newMap = new Map(prev);
              newMap.set(message.questionId, message.correct);
              return newMap;
            });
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
  }, [currentPlayerId]);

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

  const handlePlayAgain = () => {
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
          />
        );

      case "topic_reveal":
        return <TopicReveal topics={gameState.selectedTopics} countdownStartTime={null} />;

      case "countdown":
        // Show topics with countdown timer
        return <TopicReveal topics={gameState.selectedTopics} countdownStartTime={gameState.countdownStartTime} />;

      case "quiz":
        return currentPlayerId && gameState.quizStartTime ? (
          <Quiz
            questions={gameState.questions}
            players={gameState.players}
            currentPlayerId={currentPlayerId}
            quizStartTime={gameState.quizStartTime}
            onSubmitAnswer={handleSubmitAnswer}
            answeredQuestions={answeredQuestions}
            answerResults={answerResults}
          />
        ) : null;

      case "results":
        return (
          <Results
            players={gameState.players}
            winners={winners}
            questions={gameState.questions}
            onPlayAgain={handlePlayAgain}
          />
        );

      default:
        return null;
    }
  };

  return <div className="antialiased">{renderPhase()}</div>;
}
