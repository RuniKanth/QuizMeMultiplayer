import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import type { WSClientMessage, WSServerMessage } from "@shared/schema";
import { GameManager } from "./game";

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);

  // WebSocket server setup following javascript_websocket blueprint
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  
  const gameManager = new GameManager();
  const clients = new Set<WebSocket>();

  // Broadcast to all connected clients
  const broadcast = (message: WSServerMessage) => {
    const data = JSON.stringify(message);
    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  };

  // Send to specific client
  const sendToClient = (client: WebSocket, message: WSServerMessage) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  };

  // Game flow function
  const startGameFlow = async () => {
    try {
      // Start game and show topics
      await gameManager.startGame();
      
      broadcast({
        type: "game_state",
        state: gameManager.getState(),
      });

      broadcast({
        type: "topics_selected",
        topics: gameManager.getState().selectedTopics,
      });

      // Generate questions immediately and wait for them
      console.log("Starting question generation...");
      const startGenTime = Date.now();
      await gameManager.generateQuestionsFromNews();
      const genTime = Date.now() - startGenTime;
      console.log(`Questions generated in ${genTime}ms`);

      // Start countdown immediately after questions are ready
      gameManager.startCountdown();
      const countdownStartTime = Date.now();
      
      broadcast({
        type: "countdown_start",
        startTime: countdownStartTime,
      });

      // After 5 second countdown, start quiz (questions already ready)
      setTimeout(() => {
        gameManager.startQuiz();
        const quizStartTime = Date.now();
        
        const questionsWithoutAnswers = gameManager.getQuestionsWithoutAnswers();
        
        broadcast({
          type: "quiz_start",
          questions: questionsWithoutAnswers,
          startTime: quizStartTime,
        });

        // After 90 seconds, end quiz
        setTimeout(() => {
          const winners = gameManager.endQuiz();
          
          broadcast({
            type: "game_end",
            winners,
          });

          broadcast({
            type: "game_state",
            state: gameManager.getState(),
          });
        }, 90000); // 90 seconds
      }, 5000); // 5 second countdown
    } catch (error) {
      console.error("Error during game flow:", error);
      broadcast({
        type: "error",
        message: "Failed to generate questions. Please try again.",
      });
    }
  };

  wss.on("connection", (ws: WebSocket) => {
    console.log("Client connected");
    clients.add(ws);

    // Send current game state to new client
    sendToClient(ws, {
      type: "game_state",
      state: gameManager.getState(),
    });

    ws.on("message", async (data: Buffer) => {
      try {
        const message: WSClientMessage = JSON.parse(data.toString());
        console.log("Received message:", message);

        switch (message.type) {
          case "join": {
            const player = gameManager.addPlayer({ name: message.playerName });
            
            if (!player) {
              sendToClient(ws, {
                type: "error",
                message: "Maximum reached",
              });
              return;
            }

            // Notify the joining player of their ID
            sendToClient(ws, {
              type: "player_joined",
              player,
            });

            // Broadcast updated game state to all
            broadcast({
              type: "game_state",
              state: gameManager.getState(),
            });

            // Auto-start game when 2nd player joins
            if (gameManager.canStartGame() && gameManager.getState().players.length === 2) {
              setTimeout(async () => {
                await startGameFlow();
              }, 100);
            }
            break;
          }

          case "start_game": {
            // Manual start game (kept for backwards compatibility but auto-start happens on 2nd player join)
            if (!gameManager.canStartGame()) {
              sendToClient(ws, {
                type: "error",
                message: "Need 2-4 players to start",
              });
              return;
            }

            await startGameFlow();
            break;
          }

          case "submit_answer": {
            try {
              const result = gameManager.submitAnswer(
                message.playerId,
                message.questionId,
                message.answer
              );

              // Broadcast answer result to all players
              broadcast({
                type: "answer_result",
                playerId: message.playerId,
                questionId: message.questionId,
                correct: result.correct,
                newScore: result.newScore,
              });
            } catch (error) {
              console.error("Error submitting answer:", error);
              sendToClient(ws, {
                type: "error",
                message: "Failed to submit answer",
              });
            }
            break;
          }

          case "play_again": {
            // Reset game but keep players
            gameManager.resetForNewRound();
            
            broadcast({
              type: "game_state",
              state: gameManager.getState(),
            });

            // Auto-start if we have 2+ players
            if (gameManager.canStartGame()) {
              setTimeout(async () => {
                await startGameFlow();
              }, 100);
            }
            break;
          }
        }
      } catch (error) {
        console.error("Error processing message:", error);
        sendToClient(ws, {
          type: "error",
          message: "Invalid message format",
        });
      }
    });

    ws.on("close", () => {
      console.log("Client disconnected");
      clients.delete(ws);
    });

    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
      clients.delete(ws);
    });
  });

  return httpServer;
}
