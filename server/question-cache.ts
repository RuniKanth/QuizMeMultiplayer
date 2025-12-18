import type { Question } from "@shared/schema";

interface QuestionPacket {
  topics: string[];
  questions: Question[];
  generatedAt: number;
  source: "ai" | "fallback";
}

export class QuestionPacketStore {
  private cache = new Map<string, QuestionPacket>();
  private readonly MAX_AGE_MS = 30 * 60 * 1000; // 30 minutes
  private readonly TTL_MS = 5 * 60 * 60 * 1000; // 5 hours
  private lastUsedKey: string | null = null; // Track last used packet to avoid repeats

  // Create cache key from sorted topics
  private getCacheKey(topics: string[]): string {
    return [...topics].sort().join("-");
  }

  // Check if packet is still fresh
  private isFresh(packet: QuestionPacket): boolean {
    const age = Date.now() - packet.generatedAt;
    return age < this.MAX_AGE_MS;
  }

  // Check if packet is still valid (within TTL)
  private isValid(packet: QuestionPacket): boolean {
    const age = Date.now() - packet.generatedAt;
    return age < this.TTL_MS;
  }

  // Store a question packet
  store(topics: string[], questions: Question[], source: "ai" | "fallback"): void {
    const key = this.getCacheKey(topics);
    this.cache.set(key, {
      topics,
      questions,
      generatedAt: Date.now(),
      source,
    });
    console.log(`[QuestionCache] Stored ${source} packet for topics: ${topics.join(", ")}`);
  }

  // Fetch a question packet
  fetch(topics: string[]): QuestionPacket | null {
    const key = this.getCacheKey(topics);
    const packet = this.cache.get(key);

    if (!packet) {
      console.log(`[QuestionCache] Cache miss for topics: ${topics.join(", ")}`);
      return null;
    }

    if (!this.isValid(packet)) {
      console.log(`[QuestionCache] Packet expired (TTL) for topics: ${topics.join(", ")}`);
      this.cache.delete(key);
      return null;
    }

    const fresh = this.isFresh(packet);
    console.log(`[QuestionCache] Cache hit for topics: ${topics.join(", ")}, fresh: ${fresh}, source: ${packet.source}`);
    
    return packet;
  }

  // Check if we need to regenerate (packet exists but not fresh)
  needsRefresh(topics: string[]): boolean {
    const packet = this.fetch(topics);
    return packet !== null && !this.isFresh(packet);
  }

  // Clean up expired packets
  cleanup(): void {
    const now = Date.now();
    const entries = Array.from(this.cache.entries());
    for (const [key, packet] of entries) {
      if (now - packet.generatedAt > this.TTL_MS) {
        this.cache.delete(key);
        console.log(`[QuestionCache] Cleaned up expired packet: ${key}`);
      }
    }
  }

  // Get all cached topic combinations for pre-generation
  getAllCachedTopics(): string[][] {
    return Array.from(this.cache.values()).map(p => p.topics);
  }

  // Get all fresh AI-generated topic combinations (for game selection)
  getAvailableAITopics(): string[][] {
    const aiPackets = Array.from(this.cache.values())
      .filter(p => p.source === "ai" && this.isFresh(p));
    return aiPackets.map(p => p.topics);
  }

  // Get a random fresh AI packet (excludes last used packet to ensure variety on "play again")
  getRandomAIPacket(): QuestionPacket | null {
    const aiPackets = Array.from(this.cache.entries())
      .filter(([_, p]) => p.source === "ai" && this.isValid(p));
    
    if (aiPackets.length === 0) {
      return null;
    }

    // Prefer fresh packets, but allow stale if no fresh available
    const freshPackets = aiPackets.filter(([_, p]) => this.isFresh(p));
    let packetsToChooseFrom = freshPackets.length > 0 ? freshPackets : aiPackets;
    
    // Exclude last used packet if we have more than one option
    if (packetsToChooseFrom.length > 1 && this.lastUsedKey) {
      packetsToChooseFrom = packetsToChooseFrom.filter(([key, _]) => key !== this.lastUsedKey);
    }
    
    const randomIndex = Math.floor(Math.random() * packetsToChooseFrom.length);
    const [selectedKey, selectedPacket] = packetsToChooseFrom[randomIndex];
    
    // Track this packet as last used
    this.lastUsedKey = selectedKey;
    
    return selectedPacket;
  }

  // Get any random packet (AI preferred, fallback if needed)
  getRandomPacket(): QuestionPacket | null {
    const allPackets = Array.from(this.cache.values())
      .filter(p => this.isValid(p));
    
    if (allPackets.length === 0) {
      return null;
    }

    // Prefer AI packets, then fresh packets, then any valid packet
    const aiPackets = allPackets.filter(p => p.source === "ai");
    const freshAIPackets = aiPackets.filter(p => this.isFresh(p));
    
    let packetsToChooseFrom: QuestionPacket[];
    if (freshAIPackets.length > 0) {
      packetsToChooseFrom = freshAIPackets;
    } else if (aiPackets.length > 0) {
      packetsToChooseFrom = aiPackets;
    } else {
      // Fall back to any valid packet (including fallback questions)
      packetsToChooseFrom = allPackets;
    }
    
    const randomIndex = Math.floor(Math.random() * packetsToChooseFrom.length);
    return packetsToChooseFrom[randomIndex];
  }

  // Get cache stats
  getStats(): { total: number; fresh: number; stale: number } {
    let fresh = 0;
    let stale = 0;
    
    const packets = Array.from(this.cache.values());
    for (const packet of packets) {
      if (this.isFresh(packet)) {
        fresh++;
      } else {
        stale++;
      }
    }

    return { total: this.cache.size, fresh, stale };
  }
}
