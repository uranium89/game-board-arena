import type { GameModule } from '@game-board-arena/game-engine';

/**
 * Everything a bot needs to choose one move.
 *
 * Bots must be pure with respect to the game module: they receive a state and
 * return a move, and they never mutate the state they were given.
 */
export interface BotContext<State, Move> {
  /** Rules module that owns the state and legal moves. */
  readonly module: GameModule<State, Move>;
  /** Immutable position the bot must move in. */
  readonly state: State;
  /** Cancels an in-progress search. */
  readonly signal?: AbortSignal;
  /**
   * Wall-clock budget for this decision in milliseconds.
   *
   * Bots may return earlier. Bots that search must stop as soon as the budget
   * is exhausted and return their best completed result.
   */
  readonly timeBudgetMs?: number;
}

/**
 * A deterministic, cancellable move generator.
 *
 * Implementations must only return moves reported by `module.getLegalMoves`.
 * The {@link runBot} harness enforces this so an illegal move is always caught
 * before it reaches a match.
 */
export interface Bot<State, Move> {
  /** Stable identifier used in benchmarks, logs, and difficulty profiles. */
  readonly id: string;
  /** Human-readable name for UI and reports. */
  readonly name: string;
  /** Chooses a move for the position in `context`. */
  chooseMove(context: BotContext<State, Move>): Move;
}

/** Type-erased bot used by heterogeneous collections. */
export type AnyBot = Bot<unknown, unknown>;

/** Base class for every error raised by the AI package. */
export class BotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BotError';
  }
}

/** Raised when a bot returns a move that is not legal in the position. */
export class IllegalBotMoveError extends BotError {
  /** Bot that produced the invalid move. */
  readonly botId: string;
  /** The invalid move value. */
  readonly move: unknown;

  constructor(botId: string, move: unknown) {
    super(`Bot "${botId}" returned an illegal move: ${describeMove(move)}`);
    this.name = 'IllegalBotMoveError';
    this.botId = botId;
    this.move = move;
  }
}

/** Raised when a bot search observes an aborted {@link AbortSignal}. */
export class BotAbortedError extends BotError {
  constructor() {
    super('Bot move was aborted');
    this.name = 'AbortError';
  }
}

function describeMove(move: unknown): string {
  try {
    return JSON.stringify(move) ?? String(move);
  } catch {
    return String(move);
  }
}

/** Throws {@link BotAbortedError} when `signal` is present and aborted. */
export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new BotAbortedError();
  }
}

/** Options for the {@link runBot} harness. */
export interface RunBotOptions {
  /** Cancels the decision. */
  readonly signal?: AbortSignal;
  /** Wall-clock budget forwarded to the bot. */
  readonly timeBudgetMs?: number;
}

/**
 * Runs a bot and validates its choice.
 *
 * This is the single choke point between AI and a match: aborted requests throw
 * {@link BotAbortedError}, a finished or move-less position throws
 * {@link BotError}, and an illegal move throws {@link IllegalBotMoveError}.
 */
export function runBot<State, Move>(
  bot: Bot<State, Move>,
  module: GameModule<State, Move>,
  state: State,
  options: RunBotOptions = {},
): Move {
  throwIfAborted(options.signal);

  if (module.getResult(state) !== null) {
    throw new BotError(`Bot "${bot.id}" cannot move in a finished position`);
  }
  if (module.getLegalMoves(state).length === 0) {
    throw new BotError(`Bot "${bot.id}" cannot move without legal moves`);
  }

  const move = bot.chooseMove({
    module,
    state,
    signal: options.signal,
    timeBudgetMs: options.timeBudgetMs,
  });

  throwIfAborted(options.signal);

  if (!module.isLegalMove(state, move)) {
    throw new IllegalBotMoveError(bot.id, move);
  }

  return move;
}
