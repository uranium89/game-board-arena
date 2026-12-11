import type { ServerErrorCode } from '@game-board-arena/protocol';

/** One waiting player in a per-game FIFO queue. */
export interface QueueEntry {
  readonly playerId: string;
  readonly displayName: string;
  readonly gameId: string;
  readonly joinedAt: number;
  readonly fallbackAt: number;
}

export interface QueueJoinInput {
  readonly playerId: string;
  readonly displayName: string;
  readonly gameId: string;
  readonly now?: number;
  readonly fallbackMs?: number;
}

export type QueueJoinResult =
  | {
      readonly type: 'queued';
      readonly entry: QueueEntry;
      readonly position: number;
    }
  | {
      readonly type: 'matched';
      readonly gameId: string;
      readonly players: readonly [QueueEntry, QueueEntry];
    };

/** Queue errors carrying a protocol error code. */
export class QueueError extends Error {
  readonly code: ServerErrorCode;

  constructor(code: ServerErrorCode, message: string) {
    super(message);
    this.name = 'QueueError';
    this.code = code;
  }
}

export interface QuickMatchQueueOptions {
  readonly now?: () => number;
  readonly fallbackMs?: number;
}

const DEFAULT_FALLBACK_MS = 30_000;

/**
 * In-memory quick-match queue.
 *
 * Operations are synchronous, which makes join/cancel races deterministic:
 * exactly one operation observes a given pair, so a cancelled player can never
 * be paired and a matched player can never be queued twice.
 */
export class QuickMatchQueue {
  readonly #queues = new Map<string, QueueEntry[]>();
  readonly #gameByPlayer = new Map<string, string>();
  readonly #now: () => number;
  readonly #fallbackMs: number;

  constructor(options: QuickMatchQueueOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#fallbackMs = options.fallbackMs ?? DEFAULT_FALLBACK_MS;
  }

  get size(): number {
    let total = 0;
    for (const queue of this.#queues.values()) {
      total += queue.length;
    }
    return total;
  }

  join(input: QueueJoinInput): QueueJoinResult {
    if (this.#gameByPlayer.has(input.playerId)) {
      throw new QueueError('QUEUE_ALREADY_JOINED', 'You are already in a matchmaking queue');
    }
    const now = input.now ?? this.#now();
    const entry: QueueEntry = {
      playerId: input.playerId,
      displayName: input.displayName,
      gameId: input.gameId,
      joinedAt: now,
      fallbackAt: now + (input.fallbackMs ?? this.#fallbackMs),
    };
    const queue = this.#queues.get(entry.gameId) ?? [];
    queue.push(entry);
    this.#queues.set(entry.gameId, queue);
    this.#gameByPlayer.set(entry.playerId, entry.gameId);

    if (queue.length >= 2) {
      const first = queue.shift();
      const second = queue.shift();
      if (first && second) {
        this.#gameByPlayer.delete(first.playerId);
        this.#gameByPlayer.delete(second.playerId);
        if (queue.length === 0) {
          this.#queues.delete(entry.gameId);
        }
        return { type: 'matched', gameId: entry.gameId, players: [first, second] };
      }
    }

    return { type: 'queued', entry, position: queue.length };
  }

  /** Removes a player from the queue; returns `null` when they were not queued. */
  cancel(playerId: string): QueueEntry | null {
    const gameId = this.#gameByPlayer.get(playerId);
    if (!gameId) {
      return null;
    }
    this.#gameByPlayer.delete(playerId);
    const queue = this.#queues.get(gameId);
    if (!queue) {
      return null;
    }
    const index = queue.findIndex((entry) => entry.playerId === playerId);
    if (index === -1) {
      return null;
    }
    const [removed] = queue.splice(index, 1);
    if (queue.length === 0) {
      this.#queues.delete(gameId);
    }
    return removed ?? null;
  }

  /** Returns the one-based FIFO position, or `null` when not queued. */
  position(playerId: string): number | null {
    const gameId = this.#gameByPlayer.get(playerId);
    if (!gameId) {
      return null;
    }
    const index = (this.#queues.get(gameId) ?? []).findIndex(
      (entry) => entry.playerId === playerId,
    );
    return index === -1 ? null : index + 1;
  }

  /** Removes and returns entries whose AI-fallback deadline has passed. */
  checkFallback(now: number = this.#now()): readonly QueueEntry[] {
    const expired: QueueEntry[] = [];
    for (const [gameId, queue] of this.#queues.entries()) {
      const remaining = queue.filter((entry) => {
        if (entry.fallbackAt <= now) {
          expired.push(entry);
          this.#gameByPlayer.delete(entry.playerId);
          return false;
        }
        return true;
      });
      if (remaining.length === 0) {
        this.#queues.delete(gameId);
      } else {
        this.#queues.set(gameId, remaining);
      }
    }
    return expired;
  }

  clear(): void {
    this.#queues.clear();
    this.#gameByPlayer.clear();
  }
}
