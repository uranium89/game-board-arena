import { otherPlayer, type GameModule, type PlayerIndex } from '@game-board-arena/game-engine';
import { BotError, throwIfAborted, type Bot, type BotContext } from './bot.js';
import { createMinimaxBot } from './minimax.js';
import { createSeededRandom, pickRandom } from './rng.js';

/** Difficulty levels shared by the AI package and the web UI. */
export const AI_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

/** One selectable AI difficulty. */
export type AiDifficulty = (typeof AI_DIFFICULTIES)[number];

/** Default difficulty used by the play-vs-AI flow. */
export const DEFAULT_AI_DIFFICULTY: AiDifficulty = 'medium';

/** Public, translatable metadata for a difficulty level. */
export interface DifficultyProfile {
  /** Difficulty identifier. */
  readonly id: AiDifficulty;
  /** Default English label; the UI may translate by id instead. */
  readonly label: string;
  /** Default English description of the opponent's strength. */
  readonly description: string;
  /** Maximum search depth for minimax-based profiles. */
  readonly maxDepth: number;
  /** Wall-clock budget in milliseconds. */
  readonly timeBudgetMs: number;
  /** Probability of playing a uniformly random legal move instead of searching. */
  readonly randomMoveChance: number;
  /** `true` for the heuristic win/block profile. */
  readonly heuristic: boolean;
}

/** Built-in Easy/Medium/Hard profiles. */
export const AI_PROFILES: Readonly<Record<AiDifficulty, DifficultyProfile>> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    description: 'Random play that still takes an immediate win or block.',
    maxDepth: 1,
    timeBudgetMs: 50,
    randomMoveChance: 0,
    heuristic: true,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    description: 'Depth-limited search with the occasional loose move.',
    maxDepth: 3,
    timeBudgetMs: 300,
    randomMoveChance: 0.2,
    heuristic: false,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    description: 'Full time-budget alpha-beta search with strong tactical play.',
    maxDepth: 8,
    timeBudgetMs: 1000,
    randomMoveChance: 0,
    heuristic: false,
  },
};

/** Per-call overrides for a difficulty profile. */
export interface AiProfileOverrides {
  /** Overrides the maximum search depth. */
  readonly maxDepth?: number;
  /** Overrides the wall-clock budget. */
  readonly timeBudgetMs?: number;
  /** Overrides the random-move probability. */
  readonly randomMoveChance?: number;
  /** Seed for the random-move tie-break. Defaults to the difficulty id. */
  readonly seed?: number | string;
}

/** Returns `true` when `value` is a supported difficulty. */
export function isAiDifficulty(value: unknown): value is AiDifficulty {
  return typeof value === 'string' && (AI_DIFFICULTIES as readonly string[]).includes(value);
}

function isImmediateWin<State, Move>(
  module: GameModule<State, Move>,
  state: State,
  move: Move,
  player: PlayerIndex,
): boolean {
  const result = module.getResult(module.applyMove(state, move));
  return result !== null && result.kind === 'win' && result.winner === player;
}

function hasImmediateWin<State, Move>(
  module: GameModule<State, Move>,
  state: State,
  player: PlayerIndex,
): boolean {
  return module.getLegalMoves(state).some((move) => isImmediateWin(module, state, move, player));
}

/**
 * Easy opponent: take an immediate win, otherwise avoid moves that hand the
 * opponent an immediate win, otherwise pick a seeded random legal move.
 */
function createEasyBot<State, Move>(seed: number | string): Bot<State, Move> {
  return {
    id: 'easy',
    name: 'Easy bot',
    chooseMove({ module, state, signal }: BotContext<State, Move>): Move {
      throwIfAborted(signal);
      const moves = module.getLegalMoves(state);
      if (moves.length === 0) {
        throw new BotError('Easy bot cannot move without legal moves');
      }

      const rootPlayer = module.getCurrentPlayer(state);
      const winningMove = moves.find((move) => isImmediateWin(module, state, move, rootPlayer));
      if (winningMove !== undefined) {
        return winningMove;
      }

      const opponent = otherPlayer(rootPlayer);
      const safeMoves = moves.filter(
        (move) => !hasImmediateWin(module, module.applyMove(state, move), opponent),
      );
      const random = createSeededRandom(
        `${String(seed)}:${JSON.stringify(module.serialize(state))}`,
      );
      return pickRandom(random, safeMoves.length > 0 ? safeMoves : moves);
    },
  };
}

function withRandomMoves<State, Move>(
  bot: Bot<State, Move>,
  chance: number,
  seed: number | string,
): Bot<State, Move> {
  if (chance <= 0) {
    return bot;
  }

  return {
    id: bot.id,
    name: bot.name,
    chooseMove(context: BotContext<State, Move>): Move {
      throwIfAborted(context.signal);
      const moves = context.module.getLegalMoves(context.state);
      if (moves.length === 0) {
        throw new BotError(`Bot "${bot.id}" cannot move without legal moves`);
      }

      const random = createSeededRandom(
        `${String(seed)}:${JSON.stringify(context.module.serialize(context.state))}`,
      );
      if (random() < chance) {
        return pickRandom(random, moves);
      }
      return bot.chooseMove(context);
    },
  };
}

/**
 * Creates a bot for a difficulty profile.
 *
 * Overrides are applied per call so the same shared enum can drive a UI while
 * games tune strength without redefining a profile.
 */
export function createBotForDifficulty<State, Move>(
  difficulty: AiDifficulty,
  overrides: AiProfileOverrides = {},
): Bot<State, Move> {
  const profile = AI_PROFILES[difficulty];
  const seed = overrides.seed ?? difficulty;

  if (profile.heuristic) {
    return createEasyBot<State, Move>(seed);
  }

  const search = createMinimaxBot<State, Move>({
    id: difficulty,
    name: `${profile.label} bot`,
    maxDepth: overrides.maxDepth ?? profile.maxDepth,
    timeBudgetMs: overrides.timeBudgetMs ?? profile.timeBudgetMs,
  });

  return withRandomMoves(search, overrides.randomMoveChance ?? profile.randomMoveChance, seed);
}
