import {
  getGame,
  type AnyGameModule,
  type GameResult,
  type PlayerIndex,
} from '@game-board-arena/game-engine';
import {
  PROTOCOL_VERSION,
  type ClockState,
  type MatchEndReason,
  type MatchSeat,
  type MatchSnapshot,
  type MoveRejectionReason,
  type ServerMessage,
  type TimeControl,
} from '@game-board-arena/protocol';

/** One accepted move recorded for persistence and replay. */
export interface MatchMoveRecord {
  readonly playerId: string;
  readonly seat: PlayerIndex;
  readonly move: unknown;
  readonly ply: number;
  readonly at: number;
}

/** Authoritative in-memory state for one online match. */
export interface OnlineMatch {
  readonly id: string;
  readonly code: string;
  readonly gameId: string;
  readonly module: AnyGameModule;
  state: unknown;
  readonly moves: MatchMoveRecord[];
  ply: number;
  readonly seats: readonly [MatchSeat, MatchSeat];
  result: GameResult | null;
  endReason: MatchEndReason | null;
  readonly startedAt: number;
  updatedAt: number;
  turnStartedAt: number | null;
  turnDeadline: number | null;
  readonly timeControl: TimeControl | null;
  readonly remainingMs: [number, number];
  drawOffer: { readonly from: string; readonly expiresAt: number } | null;
}

export interface MatchPlayerInput {
  readonly playerId: string;
  readonly displayName: string;
  readonly seat: PlayerIndex;
}

export interface CreateMatchInput {
  readonly id: string;
  readonly code: string;
  readonly gameId: string;
  readonly players: readonly MatchPlayerInput[];
  readonly timeControl?: TimeControl | null;
  readonly now?: number;
}

export type MoveOutcome =
  | {
      readonly accepted: true;
      readonly match: OnlineMatch;
      readonly lastMove: unknown;
    }
  | {
      readonly accepted: false;
      readonly reason: MoveRejectionReason;
      readonly ply: number;
    };

export interface MatchRunnerOptions {
  readonly now?: () => number;
  readonly moduleLookup?: (gameId: string) => AnyGameModule;
}

/** Error raised when a match cannot be created. */
export class MatchCreationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MatchCreationError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function currentPlayerOf(match: OnlineMatch): PlayerIndex {
  return match.module.getCurrentPlayer(match.state);
}

function cloneSeats(players: readonly MatchPlayerInput[]): [MatchSeat, MatchSeat] {
  const sorted = [...players].sort((left, right) => left.seat - right.seat);
  if (sorted.length !== 2 || sorted[0]?.seat !== 0 || sorted[1]?.seat !== 1) {
    throw new MatchCreationError('A match requires exactly one player in each seat');
  }
  return [
    {
      playerId: sorted[0].playerId,
      displayName: sorted[0].displayName,
      seat: 0,
    },
    {
      playerId: sorted[1].playerId,
      displayName: sorted[1].displayName,
      seat: 1,
    },
  ];
}

/**
 * Pure, game-agnostic authoritative match runner.
 *
 * The runner owns the canonical state, validates turn/legality/duplicate moves,
 * and returns snapshots. It performs no I/O and has no game-specific branches,
 * so every registered module works without server changes.
 */
export class MatchRunner {
  readonly #now: () => number;
  readonly #moduleLookup: (gameId: string) => AnyGameModule;

  constructor(options: MatchRunnerOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#moduleLookup = options.moduleLookup ?? getGame;
  }

  createMatch(input: CreateMatchInput): OnlineMatch {
    let module: AnyGameModule;
    try {
      module = this.#moduleLookup(input.gameId);
    } catch (error) {
      throw new MatchCreationError(
        `Unknown game ${input.gameId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const seats = cloneSeats(input.players);
    const now = input.now ?? this.#now();
    const timeControl = input.timeControl ?? null;
    const secondsMs = timeControl ? timeControl.seconds * 1000 : 0;
    const state = module.createInitialState();

    return {
      id: input.id,
      code: input.code,
      gameId: input.gameId,
      module,
      state,
      moves: [],
      ply: 0,
      seats,
      result: null,
      endReason: null,
      startedAt: now,
      updatedAt: now,
      turnStartedAt: timeControl ? now : null,
      turnDeadline: timeControl ? now + secondsMs : null,
      timeControl,
      remainingMs: [secondsMs, secondsMs],
      drawOffer: null,
    };
  }

  /** Returns the seat for a player, or `null` when the player is not seated. */
  seatFor(match: OnlineMatch, playerId: string): PlayerIndex | null {
    return match.seats.find((seat) => seat.playerId === playerId)?.seat ?? null;
  }

  currentPlayer(match: OnlineMatch): PlayerIndex {
    return currentPlayerOf(match);
  }

  /** Applies one move after validating sender, turn, ply, and legality. */
  applyMove(
    match: OnlineMatch,
    playerId: string,
    move: unknown,
    expectedPly?: number,
    now: number = this.#now(),
  ): MoveOutcome {
    if (match.result !== null) {
      return { accepted: false, reason: 'MATCH_OVER', ply: match.ply };
    }

    const seat = this.seatFor(match, playerId);
    if (seat === null) {
      return { accepted: false, reason: 'NOT_A_PLAYER', ply: match.ply };
    }
    if (expectedPly !== undefined && expectedPly !== match.ply) {
      return { accepted: false, reason: 'STALE_MOVE', ply: match.ply };
    }
    if (currentPlayerOf(match) !== seat) {
      return { accepted: false, reason: 'NOT_YOUR_TURN', ply: match.ply };
    }
    if (!isRecord(move)) {
      return { accepted: false, reason: 'MALFORMED_MOVE', ply: match.ply };
    }

    try {
      if (!match.module.isLegalMove(match.state, move)) {
        return { accepted: false, reason: 'ILLEGAL_MOVE', ply: match.ply };
      }
    } catch {
      return { accepted: false, reason: 'MALFORMED_MOVE', ply: match.ply };
    }

    const mover = currentPlayerOf(match);
    const nextState = match.module.applyMove(match.state, move);
    const nextResult = match.module.getResult(nextState);

    this.#advanceClock(match, mover, now);

    match.state = nextState;
    match.ply += 1;
    match.moves.push({
      playerId,
      seat,
      move,
      ply: match.ply,
      at: now,
    });
    match.updatedAt = now;
    match.drawOffer = null;
    match.result = nextResult;
    match.endReason = nextResult === null ? null : 'completed';
    if (nextResult === null) {
      match.turnStartedAt = match.timeControl ? now : null;
      match.turnDeadline = match.timeControl
        ? now + (match.timeControl.mode === 'per-move' ? match.timeControl.seconds * 1000 : 0)
        : null;
      if (match.timeControl?.mode === 'total') {
        match.turnDeadline = now + match.remainingMs[currentPlayerOf(match)];
      }
    } else {
      match.turnStartedAt = null;
      match.turnDeadline = null;
    }

    return { accepted: true, match, lastMove: move };
  }

  /** Ends a match immediately when a player resigns. */
  resign(match: OnlineMatch, playerId: string, now: number = this.#now()): OnlineMatch | null {
    if (match.result !== null) {
      return null;
    }
    const seat = this.seatFor(match, playerId);
    if (seat === null) {
      return null;
    }
    this.#endWithWinner(match, seat === 0 ? 1 : 0, 'resign', now);
    return match;
  }

  /** Ends a match because a player left, disconnected too long, or was removed. */
  forfeit(
    match: OnlineMatch,
    playerId: string,
    reason: MatchEndReason = 'forfeit',
    now: number = this.#now(),
  ): OnlineMatch | null {
    if (match.result !== null) {
      return null;
    }
    const seat = this.seatFor(match, playerId);
    if (seat === null) {
      return null;
    }
    this.#endWithWinner(match, seat === 0 ? 1 : 0, reason, now);
    return match;
  }

  /** Ends the match when the active player's deadline has passed. */
  checkTimeout(match: OnlineMatch, now: number = this.#now()): boolean {
    if (match.result !== null || match.turnDeadline === null || now < match.turnDeadline) {
      return false;
    }
    const current = currentPlayerOf(match);
    this.#endWithWinner(match, current === 0 ? 1 : 0, 'timeout', now);
    return true;
  }

  /** Offers a draw; the offer expires on the next move or after `ttlMs`. */
  offerDraw(
    match: OnlineMatch,
    playerId: string,
    ttlMs = 30_000,
    now: number = this.#now(),
  ): boolean {
    if (match.result !== null || this.seatFor(match, playerId) === null) {
      return false;
    }
    match.drawOffer = { from: playerId, expiresAt: now + ttlMs };
    match.updatedAt = now;
    return true;
  }

  /** Accepts or declines the pending draw offer. */
  respondDraw(
    match: OnlineMatch,
    playerId: string,
    accept: boolean,
    now: number = this.#now(),
  ): boolean {
    const offer = match.drawOffer;
    if (!offer || match.result !== null || offer.from === playerId) {
      return false;
    }
    if (now >= offer.expiresAt) {
      match.drawOffer = null;
      return false;
    }
    if (this.seatFor(match, playerId) === null) {
      return false;
    }
    if (accept) {
      match.result = { kind: 'draw' };
      match.endReason = 'draw';
      match.turnStartedAt = null;
      match.turnDeadline = null;
      match.drawOffer = null;
      match.updatedAt = now;
    } else {
      match.drawOffer = null;
      match.updatedAt = now;
    }
    return true;
  }

  /** Clears an expired draw offer. */
  expireDrawOffer(match: OnlineMatch, now: number = this.#now()): boolean {
    if (match.drawOffer && now >= match.drawOffer.expiresAt) {
      match.drawOffer = null;
      match.updatedAt = now;
      return true;
    }
    return false;
  }

  /** Returns the public, server-synchronized clock snapshot. */
  clocks(match: OnlineMatch, now: number = this.#now()): ClockState | null {
    if (!match.timeControl || match.result !== null) {
      return null;
    }
    const remaining: [number, number] = [match.remainingMs[0], match.remainingMs[1]];
    if (match.timeControl.mode === 'total' && match.result === null && match.turnStartedAt) {
      const current = currentPlayerOf(match);
      remaining[current] = Math.max(0, remaining[current] - (now - match.turnStartedAt));
    }
    return {
      mode: match.timeControl.mode,
      seconds: match.timeControl.seconds,
      turnDeadline: match.turnDeadline,
      remainingMs: { 0: remaining[0], 1: remaining[1] },
    };
  }

  /** Builds the complete snapshot sent on start, move, resume, and end. */
  snapshot(match: OnlineMatch, now: number = this.#now()): MatchSnapshot {
    return {
      code: match.code,
      matchId: match.id,
      gameId: match.gameId,
      state: match.state,
      ply: match.ply,
      currentPlayer: currentPlayerOf(match),
      seats: [...match.seats],
      result: match.result,
      endReason: match.endReason,
      clocks: this.clocks(match, now),
      startedAt: match.startedAt,
    };
  }

  /** Builds the protocol message for a state update. */
  stateUpdate(match: OnlineMatch, lastMove: unknown, now: number = this.#now()): ServerMessage {
    return {
      v: PROTOCOL_VERSION,
      type: 'stateUpdate',
      match: this.snapshot(match, now),
      lastMove,
    };
  }

  matchStart(match: OnlineMatch, now: number = this.#now()): ServerMessage {
    return {
      v: PROTOCOL_VERSION,
      type: 'matchStart',
      match: this.snapshot(match, now),
    };
  }

  matchEnd(match: OnlineMatch, now: number = this.#now()): ServerMessage {
    return {
      v: PROTOCOL_VERSION,
      type: 'matchEnd',
      match: this.snapshot(match, now),
    };
  }

  #advanceClock(match: OnlineMatch, mover: PlayerIndex, now: number): void {
    if (!match.timeControl) {
      return;
    }
    if (match.timeControl.mode === 'total' && match.turnStartedAt !== null) {
      const elapsed = Math.max(0, now - match.turnStartedAt);
      match.remainingMs[mover] = Math.max(0, match.remainingMs[mover] - elapsed);
    }
    if (match.timeControl.mode === 'per-move') {
      match.remainingMs[mover] = match.timeControl.seconds * 1000;
    }
  }

  #endWithWinner(
    match: OnlineMatch,
    winner: PlayerIndex,
    reason: MatchEndReason,
    now: number,
  ): void {
    match.result = { kind: 'win', winner };
    match.endReason = reason;
    match.turnStartedAt = null;
    match.turnDeadline = null;
    match.drawOffer = null;
    match.updatedAt = now;
  }
}
