import type { AiDifficulty } from '@game-board-arena/game-ai';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BotMoveRequest, BotWorkerResponse } from './protocol.js';

/** Input for one worker-backed bot decision. */
export interface BotMoveInput {
  /** Registered game id. */
  readonly gameId: string;
  /** Serialized position produced by `module.serialize`. */
  readonly state: unknown;
  /** Difficulty profile to play. */
  readonly difficulty: AiDifficulty;
  /** Optional seed for reproducible decisions. */
  readonly seed?: number | string;
  /** Optional per-decision wall-clock budget. */
  readonly timeBudgetMs?: number;
}

/** Raised when a pending bot request is cancelled or abandoned. */
export class BotRequestCancelledError extends Error {
  constructor() {
    super('Bot request was cancelled');
    this.name = 'AbortError';
  }
}

/** Public hook result. */
export interface UseBotResult {
  /** Requests a move from the worker. */
  readonly requestMove: (input: BotMoveInput) => Promise<unknown>;
  /** Terminates the worker and rejects every pending request. */
  readonly cancel: () => void;
  /** `true` while at least one request is outstanding. */
  readonly isThinking: boolean;
}

interface PendingRequest {
  readonly resolve: (move: unknown) => void;
  readonly reject: (error: Error) => void;
}

function createWorker(): Worker {
  return new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' });
}

/**
 * Runs AI decisions in a dedicated module worker.
 *
 * The main thread only serializes the position and posts a message, so even a
 * long minimax search never blocks rendering or input. Cancelling terminates
 * the worker immediately and rejects pending promises, which keeps abandoned
 * matches from leaking work.
 */
export function useBot(): UseBotResult {
  const [isThinking, setIsThinking] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef(new Map<number, PendingRequest>());
  const nextRequestId = useRef(1);

  const rejectAll = useCallback((error: Error) => {
    for (const pending of pendingRef.current.values()) {
      pending.reject(error);
    }
    pendingRef.current.clear();
    setIsThinking(false);
  }, []);

  const ensureWorker = useCallback((): Worker => {
    if (workerRef.current) {
      return workerRef.current;
    }

    const worker = createWorker();
    worker.onmessage = (event: MessageEvent<BotWorkerResponse>) => {
      const message = event.data;
      const pending = pendingRef.current.get(message.requestId);
      if (!pending) {
        return;
      }
      pendingRef.current.delete(message.requestId);

      if (message.type === 'move') {
        pending.resolve(message.move);
      } else {
        const error = new Error(message.message);
        error.name = message.name;
        pending.reject(error);
      }

      if (pendingRef.current.size === 0) {
        setIsThinking(false);
      }
    };
    worker.onerror = (event) => {
      rejectAll(new Error(event.message || 'Bot worker failed'));
      worker.terminate();
      workerRef.current = null;
    };

    workerRef.current = worker;
    return worker;
  }, [rejectAll]);

  const cancel = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    rejectAll(new BotRequestCancelledError());
  }, [rejectAll]);

  const requestMove = useCallback(
    (input: BotMoveInput): Promise<unknown> => {
      const worker = ensureWorker();
      const requestId = nextRequestId.current;
      nextRequestId.current += 1;

      return new Promise<unknown>((resolve, reject) => {
        pendingRef.current.set(requestId, { resolve, reject });
        setIsThinking(true);

        const message: BotMoveRequest = {
          type: 'move',
          requestId,
          gameId: input.gameId,
          state: input.state,
          difficulty: input.difficulty,
          seed: input.seed,
          timeBudgetMs: input.timeBudgetMs,
        };
        worker.postMessage(message);
      });
    },
    [ensureWorker],
  );

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      for (const pending of pendingRef.current.values()) {
        pending.reject(new BotRequestCancelledError());
      }
      pendingRef.current.clear();
    },
    [],
  );

  return { requestMove, cancel, isThinking };
}
