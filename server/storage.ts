// Storage interface for QuizMe
// Game state is managed in-memory by GameManager (server/game.ts)
// No persistent storage needed for this multiplayer game

export interface IStorage {
  // No storage methods needed - game state is ephemeral
}

export class MemStorage implements IStorage {
  constructor() {
    // No storage needed
  }
}

export const storage = new MemStorage();
