import type { AiDifficulty } from '@game-board-arena/game-ai';

/** Request from the main thread to the bot worker. */
export interface BotMoveRequest {
  readonly type: 'move';
  /** Monotonic request id used to match responses. */
  readonly requestId: number;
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

/** Best-effort cancellation message; the hook also terminates the worker. */
export interface BotCancelMessage {
  readonly type: 'cancel';
  readonly requestId: number;
}

/** Every message accepted by the worker. */
export type BotWorkerMessage = BotMoveRequest | BotCancelMessage;

/** Successful worker response. */
export interface BotMoveResponse {
  readonly type: 'move';
  readonly requestId: number;
  readonly move: unknown;
}

/** Failed worker response. */
export interface BotErrorResponse {
  readonly type: 'error';
  readonly requestId: number;
  readonly name: string;
  readonly message: string;
}

/** Every message posted by the worker. */
export type BotWorkerResponse = BotMoveResponse | BotErrorResponse;
