/**
 * Index of a player seat in a match. Games in the platform are two-player, so
 * `0` is the first player (often "player one") and `1` is the second player.
 */
export type PlayerIndex = 0 | 1;

/**
 * Result of a finished match.
 *
 * `null` is returned by {@link GameModule.getResult} while the match is still
 * in progress, which keeps "no result yet" distinct from a draw.
 */
export type GameResult =
  | {
      /** The match ended with a winner. */
      readonly kind: 'win';
      /** Seat index of the winning player. */
      readonly winner: PlayerIndex;
    }
  | {
      /** The match ended in a draw. */
      readonly kind: 'draw';
    };

/**
 * Pure, deterministic contract implemented by every board game.
 *
 * Rules modules must not depend on the DOM, Node.js APIs, timers, or ambient
 * randomness. The same inputs must always produce the same outputs so a module
 * runs identically in the browser, in a Web Worker, and on the server.
 *
 * State values may be mutated only through {@link GameModule.applyMove}, which
 * must never mutate the state passed to it. Consumers may hold on to previous
 * states for undo, replay, and optimistic UI updates.
 *
 * @typeParam State - Immutable, serializable match state.
 * @typeParam Move - Plain-data description of a single legal move.
 */
export interface GameModule<State, Move> {
  /** Stable, URL-safe identifier (for example `tic-tac-toe`). */
  readonly id: string;
  /** Human-readable display name. */
  readonly name: string;
  /** Short description used by the game catalog. */
  readonly description: string;
  /**
   * Markdown rules explanation shown by the per-game rules dialog.
   *
   * Supports headings, unordered lists, paragraphs, and `**bold**` spans.
   */
  readonly rules: string;
  /** Minimum number of players supported by the rules. */
  readonly minPlayers: number;
  /** Maximum number of players supported by the rules. */
  readonly maxPlayers: number;

  /**
   * Creates the deterministic starting position.
   *
   * Implementations must return a fresh, deeply detached value on every call.
   */
  createInitialState(): State;

  /**
   * Returns the seat that must move next.
   *
   * The result is only meaningful while {@link GameModule.getResult} returns
   * `null`.
   */
  getCurrentPlayer(state: State): PlayerIndex;

  /**
   * Enumerates every legal move in the position.
   *
   * The order must be deterministic. The returned array is read-only and must
   * not alias mutable internal storage.
   */
  getLegalMoves(state: State): readonly Move[];

  /** Returns `true` when {@link GameModule.applyMove} would accept the move. */
  isLegalMove(state: State, move: Move): boolean;

  /**
   * Applies a legal move and returns the next state.
   *
   * @throws {IllegalMoveError} When the move is not legal in this position.
   */
  applyMove(state: State, move: Move): State;

  /**
   * Returns the match result, or `null` while the match is in progress.
   */
  getResult(state: State): GameResult | null;

  /**
   * Heuristic score of a position from one player's point of view.
   *
   * Positive values favour `forPlayer`, negative values favour the opponent,
   * and `0` is neutral. Magnitudes only matter relative to other positions
   * returned by the same module.
   */
  evaluate(state: State, forPlayer: PlayerIndex): number;

  /** Converts state to a plain, JSON-compatible value for persistence. */
  serialize(state: State): unknown;

  /**
   * Restores state produced by {@link GameModule.serialize}.
   *
   * @throws {InvalidGameStateError} When the value is not a valid state for
   * this module.
   */
  deserialize(serialized: unknown): State;
}

/**
 * Type-erased game module used by heterogeneous collections such as the
 * registry and the game catalog.
 */
export type AnyGameModule = GameModule<unknown, unknown>;

/**
 * Returns the opposing seat.
 */
export function otherPlayer(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0;
}
