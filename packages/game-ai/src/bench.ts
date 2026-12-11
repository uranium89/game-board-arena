import {
  connectFourModule,
  ticTacToeModule,
  type AnyGameModule,
} from '@game-board-arena/game-engine';
import type { AnyBot } from './bot.js';
import { runBot } from './bot.js';
import {
  AI_DIFFICULTIES,
  createBotForDifficulty,
  type AiDifficulty,
  type AiProfileOverrides,
} from './difficulty.js';

/** Win/loss record for one matrix cell. */
export interface BenchCell {
  /** Games won by the row profile. */
  readonly wins: number;
  /** Drawn games. */
  readonly draws: number;
  /** Games lost by the row profile. */
  readonly losses: number;
  /** Share of decisive games won (`wins / (wins + losses)`); draws are excluded. */
  readonly winRate: number;
}

/** Per-game win-rate matrix keyed by row profile then opponent profile. */
export type BenchMatrix = Record<string, Record<string, Record<string, BenchCell>>>;

/** Full benchmark output. */
export interface BenchmarkResult {
  /** Seed used for bot decisions. */
  readonly seed: number | string;
  /** Number of games played per profile pairing. */
  readonly gamesPerPair: number;
  /** Game ids included in the run. */
  readonly gameIds: readonly string[];
  /** Per-game matrices; self-play cells are absent. */
  readonly matrix: BenchMatrix;
  /** Hard win rate against Easy across every included game. */
  readonly hardVsEasyWinRate: number;
  /** Wall-clock duration in milliseconds. */
  readonly durationMs: number;
}

/** Options for {@link runBenchmark}. */
export interface BenchmarkOptions {
  /** Seed for every bot decision. Defaults to `'arena'`. */
  readonly seed?: number | string;
  /** Games per pairing, split evenly across seats. Defaults to 4. */
  readonly gamesPerPair?: number;
  /** Game ids to run. Defaults to every built-in game. */
  readonly gameIds?: readonly string[];
  /** Profile overrides used by the benchmark for deterministic depth caps. */
  readonly profileOverrides?: Partial<Record<AiDifficulty, AiProfileOverrides>>;
}

const GAMES: Readonly<Record<string, AnyGameModule>> = {
  [ticTacToeModule.id]: ticTacToeModule as AnyGameModule,
  [connectFourModule.id]: connectFourModule as AnyGameModule,
};

/**
 * Deterministic profile overrides.
 *
 * The benchmark caps search depth instead of relying on wall-clock time so a
 * seeded run produces the same matrix on fast and slow machines.
 */
const BENCH_OVERRIDES: Record<AiDifficulty, AiProfileOverrides> = {
  easy: {},
  medium: { maxDepth: 3, timeBudgetMs: 5000 },
  hard: { maxDepth: 5, timeBudgetMs: 5000 },
};

function createCell(wins: number, draws: number, losses: number): BenchCell {
  const decisive = wins + losses;
  return {
    wins,
    draws,
    losses,
    winRate: decisive === 0 ? 0 : wins / decisive,
  };
}

function playGame(module: AnyGameModule, first: AnyBot, second: AnyBot): { winner: 0 | 1 | null } {
  let state = module.createInitialState();

  for (let turn = 0; turn < 500; turn += 1) {
    if (module.getResult(state) !== null) {
      break;
    }
    const seat = module.getCurrentPlayer(state);
    const bot = seat === 0 ? first : second;
    const move = runBot(bot, module, state, { timeBudgetMs: 5000 });
    state = module.applyMove(state, move);
  }

  const result = module.getResult(state);
  if (result === null) {
    throw new Error(`Benchmark game exceeded 500 turns for ${module.id}`);
  }
  return { winner: result.kind === 'draw' ? null : result.winner };
}

/**
 * Runs seeded games between every pair of difficulty profiles.
 *
 * Seats alternate so each profile plays first and second an equal number of
 * times. Every decision is seeded and depth-capped, which makes the matrix
 * reproducible.
 */
export function runBenchmark(options: BenchmarkOptions = {}): BenchmarkResult {
  const started = Date.now();
  const seed = options.seed ?? 'arena';
  const gamesPerPair = Math.max(2, options.gamesPerPair ?? 4);
  const gameIds = options.gameIds ?? Object.keys(GAMES);
  const overrides = { ...BENCH_OVERRIDES, ...options.profileOverrides };
  const matrix: BenchMatrix = {};
  let hardWins = 0;
  let hardLosses = 0;

  for (const gameId of gameIds) {
    const module = GAMES[gameId];
    if (!module) {
      throw new Error(`Unknown benchmark game: ${gameId}`);
    }

    const gameMatrix: Record<string, Record<string, BenchCell>> = {};
    for (const difficulty of AI_DIFFICULTIES) {
      gameMatrix[difficulty] = {};
    }
    matrix[gameId] = gameMatrix;

    for (let left = 0; left < AI_DIFFICULTIES.length; left += 1) {
      for (let right = left + 1; right < AI_DIFFICULTIES.length; right += 1) {
        const a = AI_DIFFICULTIES[left];
        const b = AI_DIFFICULTIES[right];
        if (!a || !b) {
          continue;
        }

        let aWins = 0;
        let bWins = 0;
        let draws = 0;

        for (let index = 0; index < gamesPerPair; index += 1) {
          const aFirst = index % 2 === 0;
          const gameSeed = `${String(seed)}:${gameId}:${a}:${b}:${index}`;
          const botA = createBotForDifficulty(a, {
            ...overrides[a],
            seed: gameSeed,
          }) as AnyBot;
          const botB = createBotForDifficulty(b, {
            ...overrides[b],
            seed: gameSeed,
          }) as AnyBot;
          const first = aFirst ? botA : botB;
          const second = aFirst ? botB : botA;
          const { winner } = playGame(module, first, second);

          if (winner === null) {
            draws += 1;
          } else if ((winner === 0) === aFirst) {
            aWins += 1;
          } else {
            bWins += 1;
          }
        }

        const rowA = gameMatrix[a] ?? {};
        const rowB = gameMatrix[b] ?? {};
        gameMatrix[a] = rowA;
        gameMatrix[b] = rowB;
        rowA[b] = createCell(aWins, draws, bWins);
        rowB[a] = createCell(bWins, draws, aWins);

        if ((a === 'hard' && b === 'easy') || (a === 'easy' && b === 'hard')) {
          hardWins += a === 'hard' ? aWins : bWins;
          hardLosses += a === 'hard' ? bWins : aWins;
        }
      }
    }
  }

  return {
    seed,
    gamesPerPair,
    gameIds,
    matrix,
    hardVsEasyWinRate: hardWins + hardLosses === 0 ? 0 : hardWins / (hardWins + hardLosses),
    durationMs: Date.now() - started,
  };
}
