import {
  IllegalMoveError,
  type AnyGameModule,
  type GameResult,
} from '@game-board-arena/game-engine';

/** Immutable state for a local hot-seat match. */
export interface LocalMatchState {
  /** Current game state produced by the module. */
  readonly state: unknown;
  /** Move history in application order. */
  readonly moves: readonly unknown[];
  /** Result once the match is over, otherwise `null`. */
  readonly result: GameResult | null;
}

/** Why a local move was rejected. */
export type LocalMoveRejection = 'ILLEGAL_MOVE' | 'GAME_OVER';

/** Outcome of attempting a local move. */
export type LocalMoveOutcome =
  | { readonly accepted: true; readonly match: LocalMatchState }
  | { readonly accepted: false; readonly reason: LocalMoveRejection };

/** Creates a fresh match for a game module. */
export function createLocalMatch(module: AnyGameModule): LocalMatchState {
  return {
    state: module.createInitialState(),
    moves: [],
    result: null,
  };
}

/**
 * Applies one move to a local match.
 *
 * Illegal moves and moves after the match ends never mutate the match; the
 * caller receives a reason so it can announce the rejection politely.
 */
export function playLocalMove(
  module: AnyGameModule,
  match: LocalMatchState,
  move: unknown,
): LocalMoveOutcome {
  if (match.result !== null) {
    return { accepted: false, reason: 'GAME_OVER' };
  }
  if (!module.isLegalMove(match.state, move)) {
    return { accepted: false, reason: 'ILLEGAL_MOVE' };
  }

  let state: unknown;
  try {
    state = module.applyMove(match.state, move);
  } catch (error) {
    if (error instanceof IllegalMoveError) {
      return { accepted: false, reason: 'ILLEGAL_MOVE' };
    }
    throw error;
  }

  return {
    accepted: true,
    match: {
      state,
      moves: [...match.moves, move],
      result: module.getResult(state),
    },
  };
}

/** Returns the most recent move, or `null` before the first move. */
export function lastLocalMove(match: LocalMatchState): unknown | null {
  return match.moves.length === 0 ? null : (match.moves[match.moves.length - 1] ?? null);
}
