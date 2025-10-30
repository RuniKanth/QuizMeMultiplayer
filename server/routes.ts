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
            break;
          }

          case "start_game": {
            if (!gameManager.canStartGame()) {
              sendToClient(ws, {
                type: "error",
                message: "Need 2-4 players to start",
              });
              return;
            }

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

            // After 5 seconds, generate questions and start countdown
            setTimeout(async () => {
              try {
                // Generate questions in background
                await gameManager.generateQuestionsFromNews();
                
                // Start countdown
                gameManager.startCountdown();
                const countdownStartTime = Date.now();
                
                broadcast({
                  type: "countdown_start",
                  startTime: countdownStartTime,
                });

                // After 5 second countdown, start quiz
                setTimeout(() => {
                  gameManager.startQuiz();
                  const quizStartTime = Date.now();
                  
                  // Strip correct answers before broadcasting to clients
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
            }, 5000); // 5 seconds to show topics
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
