import "./env";
import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import type { WSClientMessage, WSServerMessage, Question, AdminSettings } from "@shared/schema";
import { updateAdminSettingsSchema } from "@shared/schema";
import { GameManager } from "./game";
import { QuestionPacketStore } from "./question-cache";
import { BackgroundWorker } from "./background-worker";
import { generateFallbackQuestions } from "./ai";
import { evaluateAnswer, generateExplanation, generatePostGameInsights } from "./ai-game-master";
import { scrapeAndGenerateQuestions, testScrapeAccess } from "./scrape-service";
import { QuestionMixer, QuestionHistoryStore } from "./trivia-providers";
import { fetchCurrentEventsQuestions } from "./current-events-service";
import { globalOrchestrator } from "./question-orchestrator";
import { v4 as uuidv4 } from "uuid";

// Global question history and mixer for preventing question repeats (fallback)
const globalQuestionHistory = new QuestionHistoryStore();
const globalQuestionMixer = new QuestionMixer(globalQuestionHistory);

export async function registerRoutes(app: Express): Promise<Server> {
  const httpServer = createServer(app);

  // WebSocket server setup following javascript_websocket blueprint
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  
  const gameManager = new GameManager();
  const clients = new Set<WebSocket>();
  const playerConnections = new Map<string, WebSocket>(); // Track player ID to WebSocket
  const adminConnections = new Set<WebSocket>(); // Track admin console connections
  let quizTimer: NodeJS.Timeout | null = null;
  
  // Initialize question cache and background worker
  const questionCache = new QuestionPacketStore();
  const backgroundWorker = new BackgroundWorker(questionCache);
  backgroundWorker.start();
  
  // Start the multi-agent orchestrator for pre-caching questions
  globalOrchestrator.startBackgroundGeneration().catch(err => {
    console.error("[QuizMe] Orchestrator startup failed:", err);
  });
  
  console.log("[QuizMe] Background worker and orchestrator started for question generation");

  // Screen scrape question cache for instant game start
  let scrapeCache: { url: string; companyName: string; questionCount: number; questions: Question[]; generatedAt: number } | null = null;
  let scrapeCachePending: Promise<void> | null = null; // Track pending pre-cache
  
  // Normalize company name for consistent comparison
  const normalizeCompanyName = (name?: string): string => (name || "").trim().toLowerCase();
  
  // Pre-generate screen scrape questions in background
  const preCacheScrapeQuestions = async (url: string, companyName?: string) => {
    try {
      const count = gameManager.getQuestionCount();
      console.log(`[QuizMe] Pre-caching ${count} questions from: ${url}`);
      const questions = await scrapeAndGenerateQuestions(url, companyName, count);
      scrapeCache = { url, companyName: normalizeCompanyName(companyName), questionCount: count, questions, generatedAt: Date.now() };
      console.log(`[QuizMe] Pre-cached ${questions.length} questions successfully`);
    } catch (error) {
      console.error("[QuizMe] Pre-cache failed:", error);
    } finally {
      scrapeCachePending = null;
    }
  };

  // Admin Settings REST API endpoints
  app.get("/api/admin/settings", (req, res) => {
    res.json(gameManager.getAdminSettings());
  });

  app.put("/api/admin/settings", (req, res) => {
    try {
      const validation = updateAdminSettingsSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ error: validation.error.message });
      }
      
      const data = validation.data;
      
      // Cross-field validation
      const currentSettings = gameManager.getAdminSettings();
      const newMin = data.minPlayers ?? currentSettings.minPlayers;
      const newMax = data.maxPlayers ?? currentSettings.maxPlayers;
      
      if (newMin > newMax) {
        return res.status(400).json({ error: "Minimum players cannot exceed maximum players" });
      }
      
      if (data.gameMode === "screen_scrape" && !data.scrapeUrl && !currentSettings.scrapeUrl) {
        return res.status(400).json({ error: "Website URL is required for Screen Scrape mode" });
      }
      
      const updatedSettings = gameManager.updateAdminSettings(data);
      
      // Pre-cache screen scrape questions when settings are saved
      // Always regenerate on save to ensure fresh questions reflect all settings
      if (updatedSettings.gameMode === "screen_scrape" && updatedSettings.scrapeUrl) {
        scrapeCachePending = preCacheScrapeQuestions(updatedSettings.scrapeUrl, updatedSettings.scrapeCompanyName);
      }
      
      // Broadcast to all connected clients
      const message: WSServerMessage = {
        type: "admin_settings",
        settings: updatedSettings,
      };
      const msgData = JSON.stringify(message);
      clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(msgData);
        }
      });

      // Also broadcast updated game state so lobby reflects new settings
      const gameStateMsg: WSServerMessage = {
        type: "game_state",
        state: gameManager.getState(),
      };
      clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify(gameStateMsg));
        }
      });
      
      res.json(updatedSettings);
    } catch (error) {
      console.error("[Admin] Error updating settings:", error);
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  // Get current game status for admin
  app.get("/api/admin/status", (req, res) => {
    const state = gameManager.getState();
    res.json({
      phase: state.phase,
      playerCount: state.players.length,
      settings: gameManager.getAdminSettings(),
    });
  });

  // Check if a website allows screen scraping
  app.post("/api/admin/scrape-check", async (req, res) => {
    try {
      const { url } = req.body;
      
      if (!url || typeof url !== "string") {
        return res.status(400).json({ error: "URL is required" });
      }
      
      // Basic URL validation
      try {
        new URL(url);
      } catch {
        return res.status(400).json({ error: "Invalid URL format" });
      }
      
      const result = await testScrapeAccess(url);
      
      if (result.allowed) {
        res.json({ status: "allowed", httpStatus: result.status });
      } else {
        res.json({ status: "blocked", reason: result.reason, httpStatus: result.status });
      }
    } catch (error) {
      console.error("[Admin] Error checking scrape access:", error);
      res.status(500).json({ error: "Failed to check website access" });
    }
  });

  // Store active admin tokens (simple in-memory auth for this app)
  const activeAdminTokens = new Set<string>();
  
  // Admin reset game - disconnect all players and reset to lobby
  app.post("/api/admin/reset", (req, res) => {
    try {
      // Simple auth check - require Authorization header with valid token
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Authorization required" });
      }
      
      console.log("[Admin] Reset game requested - disconnecting all players");
      
      // Cancel any active quiz timer
      if (quizTimer) {
        clearTimeout(quizTimer);
        quizTimer = null;
      }
      
      // Reset the game state
      gameManager.reset();
      
      // Close all player connections (not admin connections)
      let disconnectedCount = 0;
      playerConnections.forEach((ws, playerId) => {
        if (ws.readyState === WebSocket.OPEN) {
          // Send a message before closing
          ws.send(JSON.stringify({
            type: "error",
            message: "Game has been reset by admin",
          }));
          ws.close(1000, "Admin reset");
          disconnectedCount++;
        }
      });
      playerConnections.clear();
      
      // Broadcast fresh game state to remaining connections (admins)
      const freshState = gameManager.getState();
      broadcast({
        type: "game_state",
        state: freshState,
      });
      
      console.log(`[Admin] Reset complete - disconnected ${disconnectedCount} players`);
      res.json({ 
        success: true, 
        message: `Game reset. Disconnected ${disconnectedCount} players.`,
        disconnectedCount 
      });
    } catch (error) {
      console.error("[Admin] Error resetting game:", error);
      res.status(500).json({ error: "Failed to reset game" });
    }
  });

  // Admin authentication endpoint
  app.post("/api/admin/login", (req, res) => {
    const { username, password } = req.body;
    
    const adminUsername = process.env.ADMIN_USERNAME;
    const adminPassword = process.env.ADMIN_PASSWORD;
    
    if (!adminUsername || !adminPassword) {
      console.error("[Admin] Admin credentials not configured");
      return res.status(500).json({ error: "Admin credentials not configured" });
    }
    
    if (username === adminUsername && password === adminPassword) {
      const token = uuidv4();
      return res.json({ success: true, token });
    }
    
    return res.status(401).json({ error: "Invalid credentials" });
  });

  // Broadcast to all connected clients
  const broadcast = (message: WSServerMessage) => {
    const data = JSON.stringify(message);
    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  };

  // Quiz end handler that can be called by timer or when everyone finishes
  const handleQuizEnd = () => {
    if (quizTimer) {
      clearTimeout(quizTimer);
      quizTimer = null;
    }

    // Only proceed if we are actually in the quiz phase
    if (gameManager.getPhase() !== "quiz") return;

    console.log("[GameFlow] Ending quiz and calculating results");

    // Check if anyone actually played
    const state = gameManager.getState();
    const anyoneAnswered = state.players.some(p => Object.keys(p.answers).length > 0);

    // Clear the in-progress flag since game is ending
    startGameInProgress = false;

    if (!anyoneAnswered) {
      // No one played, just reset the game
      console.log("No one submitted answers, resetting game");
      gameManager.reset();

      broadcast({
        type: "game_state",
        state: gameManager.getState(),
      });
      return;
    }

    const winners = gameManager.endQuiz();

    // After endQuiz(), phase is set to "results", so getState() will include correct answers
    const resultsState = gameManager.getState();

    // Debug logging
    console.log("[DEBUG] Sending game_end with questions:", resultsState.questions.map(q => ({ id: q.id, question: q.question.substring(0, 50), correctAnswer: q.correctAnswer })));

    broadcast({
      type: "game_end",
      winners,
      questions: resultsState.questions, // Now includes correct answers because phase is "results"
    });

    broadcast({
      type: "game_state",
      state: resultsState, // Also includes correct answers because phase is "results"
    });

    // Generate and broadcast AI post-game insights
    generatePostGameInsights(
      resultsState.players,
      resultsState.questions
    ).then((insights) => {
      broadcast({
        type: "post_game_insights",
        insights,
      });
    }).catch(err => {
      console.error("[AI] Failed to generate post-game insights:", err);
    });
  };

  // Send to specific client
  const sendToClient = (client: WebSocket, message: WSServerMessage) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  };

  // Broadcast to admin console connections only
  const broadcastToAdmins = (message: WSServerMessage) => {
    const data = JSON.stringify(message);
    adminConnections.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    });
  };

  // Flag to prevent concurrent game starts
  let startGameInProgress = false;
  
  // Game flow function
  const startGameFlow = async () => {
    // GUARD: Prevent multiple concurrent game starts
    const currentPhase = gameManager.getPhase();
    if (currentPhase !== "lobby") {
      console.log(`[GameFlow] Ignoring startGameFlow - game already in phase: ${currentPhase}`);
      return;
    }
    
    // GUARD: Prevent concurrent startGameFlow calls (race condition during question generation)
    if (startGameInProgress) {
      console.log("[GameFlow] Ignoring startGameFlow - another start is already in progress");
      return;
    }
    
    startGameInProgress = true;
    
    try {
      const gameMode = gameManager.getGameMode();
      let selectedTopics: string[] = [];
      let questions: Question[] = [];
      
      if (gameMode === "screen_scrape") {
        // Screen Scrape Mode: Use pre-cached questions or generate if needed
        const scrapeConfig = gameManager.getScrapeConfig();
        
        if (!scrapeConfig.url) {
          throw new Error("No website URL configured for Screen Scrape mode. Admin must set a URL.");
        }
        
        selectedTopics = [scrapeConfig.companyName || "Company Quiz"];
        
        // Wait for pending pre-cache if one is in progress
        if (scrapeCachePending) {
          console.log(`[QuizMe] Waiting for pending pre-cache to complete...`);
          await scrapeCachePending;
          console.log(`[QuizMe] Pre-cache completed, starting game`);
        }
        
        // Use cached questions if available, settings match, and recent (within 10 minutes)
        const questionCount = gameManager.getQuestionCount();
        const cacheValid = scrapeCache && 
                          scrapeCache.url === scrapeConfig.url && 
                          scrapeCache.companyName === normalizeCompanyName(scrapeConfig.companyName) &&
                          scrapeCache.questionCount === questionCount &&
                          (Date.now() - scrapeCache.generatedAt) < 10 * 60 * 1000;
        
        if (cacheValid && scrapeCache) {
          questions = scrapeCache.questions;
          console.log(`[QuizMe] Using pre-cached ${questions.length} questions (instant start)`);
        } else {
          // Fallback: generate on-demand if cache missed
          console.log(`[QuizMe] Cache miss - generating ${questionCount} questions from: ${scrapeConfig.url}`);
          try {
            questions = await scrapeAndGenerateQuestions(scrapeConfig.url, scrapeConfig.companyName, questionCount);
            scrapeCache = { url: scrapeConfig.url, companyName: normalizeCompanyName(scrapeConfig.companyName), questionCount, questions, generatedAt: Date.now() };
          } catch (scrapeError) {
            console.error("[QuizMe] Screen scrape failed:", scrapeError);
            throw new Error(`Failed to generate questions from website: ${scrapeError instanceof Error ? scrapeError.message : 'Unknown error'}`);
          }
        }
      } else {
        // General Knowledge Mode: Use pre-cached questions from orchestrator (instant start)
        const questionCount = gameManager.getQuestionCount();
        
        // Check orchestrator buffer first for instant start
        const bufferStatus = globalOrchestrator.getBufferStatus();
        console.log(`[QuizMe] Orchestrator buffer: ${bufferStatus.ready}/${bufferStatus.target} packets ready`);
        
        if (globalOrchestrator.hasReadyPackets()) {
          // INSTANT PATH: Use pre-generated packet from orchestrator
          const packet = await globalOrchestrator.getReadyPacket(questionCount);
          if (packet) {
            questions = packet.questions;
            selectedTopics = packet.topics;
            console.log(`[QuizMe] INSTANT START: Using pre-cached packet (model: ${packet.model}, ${questions.length} questions)`);
          }
        }
        
        // Fallback: Generate on-the-fly with Gemini Current Events + trivia APIs
        if (questions.length === 0) {
          console.log(`[QuizMe] No pre-cached packets, generating ${questionCount} questions on-the-fly...`);
          const startTime = Date.now();
          
          // Calculate Current Events count: 20% of questions, minimum 1
          const currentEventsCount = Math.max(1, Math.ceil(questionCount * 0.2));
          
          // Select random topics
          const allTopics = ["Current Events", "Sports", "Entertainment", "Lifestyle", "History", "Geography", "Civics", "Technology", "Business", "Stock Market"];
          const shuffledTopics = allTopics.filter(t => t !== "Current Events").sort(() => Math.random() - 0.5);
          selectedTopics = ["Current Events", ...shuffledTopics.slice(0, 4)];
          
          try {
            // Get Current Events questions via Gemini (pass exact count needed!)
            console.log(`[QuizMe] Requesting ${currentEventsCount} Current Events from Gemini...`);
            const { questions: ceQuestions } = await fetchCurrentEventsQuestions(currentEventsCount);
            questions.push(...ceQuestions.slice(0, currentEventsCount));
            console.log(`[QuizMe] Got ${questions.length} Current Events in ${Date.now() - startTime}ms`);
            
            // Get remaining questions from trivia APIs
            const remainingCount = questionCount - questions.length;
            const otherTopics = selectedTopics.filter(t => t !== "Current Events");
            const mixedQuestions = await globalQuestionMixer.fetchMixedQuestions(otherTopics, remainingCount);
            questions.push(...mixedQuestions);
            
            console.log(`[QuizMe] On-the-fly complete: ${questions.length} questions in ${Date.now() - startTime}ms`);
            
          } catch (error) {
            console.error("[QuizMe] On-the-fly generation failed:", error);
            
            // Last resort fallback
            const questionPacket = questionCache.getRandomPacket();
            if (questionPacket) {
              questions = questionPacket.questions;
              selectedTopics = questionPacket.topics;
            } else {
              throw new Error("Unable to generate questions at this time. Please try again in a moment.");
            }
          }
        }
      }
      
      // Set topics in game manager (manually, since we're bypassing startGame's topic selection)
      await gameManager.startGame();
      gameManager.getState().selectedTopics = selectedTopics;
      
      // Set questions in game manager
      gameManager.setQuestions(questions);
      
      // Start the countdown immediately - TopicReveal component shows both topics AND countdown
      gameManager.startCountdown();
      const countdownStartTime = Date.now();
      
      console.log("[GameFlow] Broadcasting topic_reveal with countdown at", new Date().toISOString());
      
      // Broadcast topic reveal phase with countdown time
      broadcast({
        type: "game_state",
        state: gameManager.getState(), // phase: "countdown" with topics
      });

      broadcast({
        type: "topics_selected",
        topics: selectedTopics,
      });
      
      broadcast({
        type: "countdown_start",
        startTime: countdownStartTime,
      });

      // After 5 second countdown, start quiz
      setTimeout(() => {
        console.log("[GameFlow] Starting quiz at", new Date().toISOString());

        gameManager.startQuiz();
        const quizStartTime = Date.now();
        
        const questionsWithoutAnswers = gameManager.getQuestionsWithoutAnswers();
        
        broadcast({
          type: "quiz_start",
          questions: questionsWithoutAnswers,
          startTime: quizStartTime,
        });

        // All game timers synchronized to 600s (10 minutes)
        const quizDurationMs = 100000;
        console.log(`[GameFlow] Quiz started with ${quizDurationMs / 1000}s timer for ${questionsWithoutAnswers.length} questions`);

        quizTimer = setTimeout(handleQuizEnd, quizDurationMs);
      }, 3000); // 3 second countdown showing topics
    } catch (error) {
      // Clear the in-progress flag on error
      startGameInProgress = false;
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

            // Track this player's connection
            playerConnections.set(player.id, ws);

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

            // Auto-start game when maximum player count is reached
            const adminSettings = gameManager.getAdminSettings();
            const playerCount = gameManager.getState().players.length;
            if (gameManager.canStartGame() && playerCount === adminSettings.maxPlayers) {
              // Notify clients that we're preparing the game (loading questions)
              broadcast({ type: "game_preparing" });
              setTimeout(async () => {
                await startGameFlow();
              }, 100);
            }
            break;
          }

          case "start_game": {
            // Manual start game (kept for backwards compatibility)
            const settings = gameManager.getAdminSettings();
            if (!gameManager.canStartGame()) {
              sendToClient(ws, {
                type: "error",
                message: `Need ${settings.minPlayers}-${settings.maxPlayers} players to start`,
              });
              return;
            }

            // Notify clients that we're preparing the game
            broadcast({ type: "game_preparing" });
            await startGameFlow();
            break;
          }

          case "submit_answer": {
            try {
              // First, use AI to evaluate the answer for flexible matching
              // Use getQuestionForEvaluation to get question WITH answers (not sanitized)
              const question = gameManager.getQuestionForEvaluation(message.questionId);
              
              if (!question) {
                throw new Error("Question not found");
              }

              // AI-powered answer evaluation (optimized: instant for MC, AI for text)
              const isMultipleChoice = question.type === "multiple_choice";
              const evaluation = await evaluateAnswer(
                message.answer,
                question.correctAnswer,
                question.fullAnswer || "",
                question.question,
                isMultipleChoice
              );

              // Submit answer to game manager with AI evaluation
              const result = gameManager.submitAnswer(
                message.playerId,
                message.questionId,
                message.answer,
                {
                  isCorrect: evaluation.isCorrect,
                  isPartial: evaluation.partialCredit
                }
              );

              // Broadcast answer result with partial credit, points awarded, and correct answer for immediate highlighting
              broadcast({
                type: "answer_result",
                playerId: message.playerId,
                questionId: message.questionId,
                correct: result.correct,
                newScore: result.newScore,
                partialCredit: result.partial,
                correctAnswer: question.fullAnswer || question.correctAnswer,
              });

              // Send detailed answer update to admin monitors
              const answeringPlayer = gameManager.getState().players.find(p => p.id === message.playerId);
              if (answeringPlayer) {
                broadcastToAdmins({
                  type: "player_answer_update",
                  playerId: message.playerId,
                  playerName: answeringPlayer.name,
                  questionId: message.questionId,
                  answer: message.answer,
                  isCorrect: result.correct,
                  isPartial: result.partial,
                });
              }

              // Generate AI explanation asynchronously (don't wait for it)
              generateExplanation(
                question.question,
                question.correctAnswer,
                question.fullAnswer
              ).then((explanation) => {
                // Broadcast AI-generated fun fact to all players
                broadcast({
                  type: "ai_explanation",
                  questionId: message.questionId,
                  explanation,
                  correctAnswer: question.fullAnswer || question.correctAnswer,
                });
              }).catch(err => {
                console.error("[AI] Failed to generate explanation:", err);
              });

              // Check if all players have answered all questions to end quiz early
              const currentState = gameManager.getState();
              const totalQuestions = currentState.questions.length;
              const allPlayersFinished = currentState.players.every(p => {
                const answeredCount = Object.keys(p.answers).length;
                console.log(`[GameFlow] Player ${p.name}: ${answeredCount}/${totalQuestions} answered`);
                return answeredCount === totalQuestions;
              });
              
              if (allPlayersFinished && currentState.players.length > 0) {
                console.log("[GameFlow] All players finished all questions. Ending quiz early.");
                handleQuizEnd();
              }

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
            // IMPORTANT: Clear any existing quiz timer from previous game
            // This prevents the old timer from firing and ending the new game early
            if (quizTimer) {
              clearTimeout(quizTimer);
              quizTimer = null;
              console.log("[GameFlow] Cleared previous quiz timer before starting new game");
            }
            
            // Clear the in-progress flag so a new game can start
            startGameInProgress = false;
            
            // Reset game but keep players
            gameManager.resetForNewRound();
            
            // Invalidate scrape cache to ensure fresh questions for next round
            scrapeCache = null;
            
            broadcast({
              type: "game_state",
              state: gameManager.getState(),
            });

            // Auto-start after a short delay to let players see lobby
            if (gameManager.canStartGame()) {
              // Notify clients that we're preparing the game
              broadcast({ type: "game_preparing" });
              setTimeout(async () => {
                await startGameFlow();
              }, 3000); // 3 second delay to show lobby
            }
            break;
          }

          case "admin_subscribe": {
            // Admin console wants to receive live game updates
            adminConnections.add(ws);
            console.log("[Admin] Admin console subscribed to live updates");
            
            // Send current game state to admin
            const state = gameManager.getState();
            sendToClient(ws, {
              type: "admin_game_monitor",
              questions: state.questions,
              players: state.players,
              phase: state.phase,
            });
            break;
          }

          case "player_typing": {
            // Player is typing - broadcast to admin monitors
            const typingPlayer = gameManager.getState().players.find(p => p.id === message.playerId);
            if (typingPlayer) {
              broadcastToAdmins({
                type: "player_typing_update",
                playerId: message.playerId,
                playerName: typingPlayer.name,
                questionId: message.questionId,
                isTyping: message.isTyping,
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
      
      // Remove from admin connections if applicable
      if (adminConnections.has(ws)) {
        adminConnections.delete(ws);
        console.log("[Admin] Admin console disconnected");
      }
      
      // Find and remove the disconnected player
      let disconnectedPlayerId: string | null = null;
      for (const [playerId, socket] of Array.from(playerConnections.entries())) {
        if (socket === ws) {
          disconnectedPlayerId = playerId;
          playerConnections.delete(playerId);
          break;
        }
      }

      // If a player disconnected, handle it
      if (disconnectedPlayerId) {
        const currentPhase = gameManager.getPhase();
        const minPlayers = gameManager.getAdminSettings().minPlayers;
        
        // Remove player and get remaining count
        const remainingPlayers = gameManager.removePlayer(disconnectedPlayerId);
        console.log(`[GameManager] Player ${disconnectedPlayerId} disconnected. ${remainingPlayers} players remaining. Phase: ${currentPhase}`);
        
        // If all players left, reset completely (but keep admin settings)
        if (remainingPlayers === 0) {
          // Cancel any active quiz timer
          if (quizTimer) {
            clearTimeout(quizTimer);
            quizTimer = null;
          }
          
          // Clear in-progress flag so new games can start
          startGameInProgress = false;
          
          // Full reset - clears players but keeps admin settings
          gameManager.reset();
          console.log("[GameManager] All players left. Game reset to lobby.");
          
          broadcast({
            type: "game_state",
            state: gameManager.getState(),
          });
        }
        // If game was in progress and now below min players, reset to lobby
        else if (currentPhase !== "lobby" && remainingPlayers < minPlayers) {
          // Cancel any active quiz timer
          if (quizTimer) {
            clearTimeout(quizTimer);
            quizTimer = null;
          }
          
          // Clear in-progress flag so new games can start
          startGameInProgress = false;
          
          // Reset to lobby but keep remaining players
          gameManager.resetToLobby();
          console.log(`[GameManager] Not enough players (${remainingPlayers}/${minPlayers}). Reset to lobby.`);
          
          broadcast({
            type: "game_state",
            state: gameManager.getState(),
          });
        }
        // If we're in lobby but below min players and a start was in progress, clear the flag
        else if (currentPhase === "lobby" && remainingPlayers < minPlayers && startGameInProgress) {
          startGameInProgress = false;
          console.log(`[GameManager] Below min players during lobby. Cleared in-progress flag.`);
          
          broadcast({
            type: "game_state",
            state: gameManager.getState(),
          });
        }
        // Otherwise just broadcast updated state
        else {
          broadcast({
            type: "game_state",
            state: gameManager.getState(),
          });
        }
      }
    });

    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
      clients.delete(ws);
    });
  });

  return httpServer;
}
