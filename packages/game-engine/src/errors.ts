/**
 * Thrown when a move is applied that is not legal in the current position.
 *
 * The error carries the module identifier and the rejected move so callers can
 * log or surface precise diagnostics without parsing the message.
 */
export class IllegalMoveError extends Error {
  /** Stable machine-readable error code. */
  readonly code = 'ILLEGAL_MOVE';
  /** Identifier of the game module that rejected the move. */
  readonly gameId: string;
  /** The rejected move value, exactly as supplied by the caller. */
  readonly move: unknown;

  constructor(gameId: string, move: unknown, message?: string) {
    super(message ?? `Illegal move for game "${gameId}"`);
    this.name = 'IllegalMoveError';
    this.gameId = gameId;
    this.move = move;
  }
}

/**
 * Thrown when a game module is registered with an identifier that is already
 * present in the registry.
 */
export class DuplicateGameIdError extends Error {
  /** Stable machine-readable error code. */
  readonly code = 'DUPLICATE_GAME_ID';
  /** The conflicting game identifier. */
  readonly gameId: string;

  constructor(gameId: string) {
    super(`A game with id "${gameId}" is already registered`);
    this.name = 'DuplicateGameIdError';
    this.gameId = gameId;
  }
}

/**
 * Thrown when a game identifier is not present in the registry.
 */
export class UnknownGameError extends Error {
  /** Stable machine-readable error code. */
  readonly code = 'UNKNOWN_GAME';
  /** The requested game identifier. */
  readonly gameId: string;

  constructor(gameId: string) {
    super(`No game is registered with id "${gameId}"`);
    this.name = 'UnknownGameError';
    this.gameId = gameId;
  }
}

/**
 * Thrown when serialized state cannot be restored into a valid match state.
 */
export class InvalidGameStateError extends Error {
  /** Stable machine-readable error code. */
  readonly code = 'INVALID_GAME_STATE';
  /** Identifier of the game module that rejected the value. */
  readonly gameId: string;

  constructor(gameId: string, message?: string) {
    super(message ?? `Serialized state is not valid for game "${gameId}"`);
    this.name = 'InvalidGameStateError';
    this.gameId = gameId;
  }
}
