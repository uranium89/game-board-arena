import type { GameModule, PlayerIndex } from '@game-board-arena/game-engine';
import { BotAbortedError, BotError, throwIfAborted, type Bot, type BotContext } from './bot.js';

/** Options for {@link createMinimaxBot}. */
export interface MinimaxOptions {
  /** Maximum iterative-deepening depth. Defaults to 8. */
  readonly maxDepth?: number;
  /** Default wall-clock budget in milliseconds. Defaults to 1000. */
  readonly timeBudgetMs?: number;
  /** Enables the transposition table. Defaults to `true`. */
  readonly useTranspositionTable?: boolean;
  /** Overrides the default bot identifier. */
  readonly id?: string;
  /** Overrides the default display name. */
  readonly name?: string;
}

type Bound = 'exact' | 'lower' | 'upper';

interface TranspositionEntry<Move> {
  readonly depth: number;
  readonly score: number;
  readonly bound: Bound;
  readonly bestMove?: Move;
}

class SearchTimeout extends Error {
  constructor() {
    super('Search time budget exhausted');
    this.name = 'SearchTimeout';
  }
}

interface SearchContext<State, Move> {
  readonly module: GameModule<State, Move>;
  readonly rootPlayer: PlayerIndex;
  readonly deadline: number;
  readonly signal?: AbortSignal;
  readonly table: Map<string, TranspositionEntry<Move>> | null;
  nodes: number;
}

const TIME_CHECK_INTERVAL = 32;

function currentTime(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now();
}

function isWinFor(
  result: ReturnType<GameModule<unknown, unknown>['getResult']>,
  player: PlayerIndex,
) {
  return result !== null && result.kind === 'win' && result.winner === player;
}

/**
 * Creates a generic iterative-deepening alpha-beta minimax bot.
 *
 * The bot searches the game module's legal-move tree with alpha-beta pruning,
 * orders moves by a one-ply static evaluation, optionally reuses a
 * transposition table, and stops at the configured wall-clock budget. It never
 * exceeds the budget by more than one time-check interval, and returns the best
 * move from the last fully completed depth.
 */
export function createMinimaxBot<State, Move>(options: MinimaxOptions = {}): Bot<State, Move> {
  const maxDepth = Math.max(1, options.maxDepth ?? 8);
  const defaultBudget = Math.max(0, options.timeBudgetMs ?? 1000);
  const useTable = options.useTranspositionTable ?? true;

  return {
    id: options.id ?? 'minimax',
    name: options.name ?? 'Minimax',

    chooseMove({ module, state, signal, timeBudgetMs }: BotContext<State, Move>): Move {
      throwIfAborted(signal);

      const moves = module.getLegalMoves(state);
      if (moves.length === 0) {
        throw new BotError(`Minimax cannot move without legal moves`);
      }
      if (moves.length === 1) {
        return moves[0] as Move;
      }

      const immediateWin = findImmediateWin(module, state, moves);
      if (immediateWin !== undefined) {
        return immediateWin;
      }

      const rootPlayer = module.getCurrentPlayer(state);
      const budget = Math.max(0, timeBudgetMs ?? defaultBudget);
      const context: SearchContext<State, Move> = {
        module,
        rootPlayer,
        deadline: currentTime() + budget,
        signal,
        table: useTable ? new Map() : null,
        nodes: 0,
      };

      let bestMove = moves[0] as Move;
      let ordered = moves.slice();

      for (let depth = 1; depth <= maxDepth; depth += 1) {
        let alpha = -Infinity;
        const beta = Infinity;
        let bestThisDepth: Move | undefined;
        let bestScore = -Infinity;
        let completed = true;
        const tableKey = positionKey(module, state);

        try {
          for (const move of ordered) {
            checkDeadline(context);
            const child = module.applyMove(state, move);
            const score = search(context, child, depth - 1, alpha, beta, 1);
            if (score > bestScore) {
              bestScore = score;
              bestThisDepth = move;
            }
            if (score > alpha) {
              alpha = score;
            }
          }
        } catch (error) {
          if (error instanceof SearchTimeout) {
            completed = false;
          } else {
            throw error;
          }
        }

        if (bestThisDepth !== undefined) {
          bestMove = bestThisDepth;
          context.table?.set(tableKey, {
            depth,
            score: bestScore,
            bound: 'exact',
            bestMove,
          });
        }

        if (!completed || bestScore === Infinity) {
          break;
        }

        // Re-order the next iteration with the best move first.
        ordered = [bestMove, ...ordered.filter((move) => move !== bestMove)];
      }

      return bestMove;
    },
  };
}

function findImmediateWin<State, Move>(
  module: GameModule<State, Move>,
  state: State,
  moves: readonly Move[],
): Move | undefined {
  const rootPlayer = module.getCurrentPlayer(state);
  for (const move of moves) {
    if (isWinFor(module.getResult(module.applyMove(state, move)), rootPlayer)) {
      return move;
    }
  }
  return undefined;
}

function positionKey<State, Move>(module: GameModule<State, Move>, state: State): string {
  return JSON.stringify(module.serialize(state));
}

function checkDeadline<State, Move>(context: SearchContext<State, Move>): void {
  throwIfAborted(context.signal);
  if ((context.nodes & (TIME_CHECK_INTERVAL - 1)) === 0 && currentTime() > context.deadline) {
    throw new SearchTimeout();
  }
}

function search<State, Move>(
  context: SearchContext<State, Move>,
  state: State,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
): number {
  context.nodes += 1;
  if (context.signal?.aborted) {
    throw new BotAbortedError();
  }
  checkDeadline(context);

  const { module, rootPlayer, table } = context;
  const key = positionKey(module, state);
  const originalAlpha = alpha;

  const cached = table?.get(key);
  if (cached && cached.depth >= depth) {
    if (cached.bound === 'exact') {
      return cached.score;
    }
    if (cached.bound === 'lower') {
      alpha = Math.max(alpha, cached.score);
    } else {
      beta = Math.min(beta, cached.score);
    }
    if (alpha >= beta) {
      return cached.score;
    }
  }

  const result = module.getResult(state);
  if (result !== null) {
    return module.evaluate(state, rootPlayer);
  }

  if (depth <= 0) {
    return module.evaluate(state, rootPlayer);
  }

  const maximizing = module.getCurrentPlayer(state) === rootPlayer;
  const moves = orderMoves(
    context,
    state,
    module.getLegalMoves(state),
    maximizing,
    cached?.bestMove,
  );
  let bestScore = maximizing ? -Infinity : Infinity;
  let bestMove: Move | undefined;

  for (const move of moves) {
    const child = module.applyMove(state, move);
    const score = search(context, child, depth - 1, alpha, beta, ply + 1);
    if (maximizing) {
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      alpha = Math.max(alpha, bestScore);
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMove = move;
      }
      beta = Math.min(beta, bestScore);
    }
    if (alpha >= beta) {
      break;
    }
  }

  const bound: Bound = bestScore <= originalAlpha ? 'upper' : bestScore >= beta ? 'lower' : 'exact';
  table?.set(key, { depth, score: bestScore, bound, bestMove });

  return bestScore;
}

function orderMoves<State, Move>(
  context: SearchContext<State, Move>,
  state: State,
  moves: readonly Move[],
  maximizing: boolean,
  preferred: Move | undefined,
): readonly Move[] {
  if (moves.length <= 1) {
    return moves;
  }

  const { module, rootPlayer } = context;
  const scored = moves.map((move, index) => ({
    move,
    index,
    score: module.evaluate(module.applyMove(state, move), rootPlayer),
  }));

  scored.sort((left, right) => {
    const difference = maximizing ? right.score - left.score : left.score - right.score;
    return difference === 0 ? left.index - right.index : difference;
  });

  const ordered = scored.map((entry) => entry.move);
  if (preferred !== undefined) {
    const preferredIndex = ordered.indexOf(preferred);
    if (preferredIndex > 0) {
      const [first] = ordered.splice(preferredIndex, 1);
      if (first !== undefined) {
        ordered.unshift(first);
      }
    }
  }
  return ordered;
}
