import { getEngineInfo } from '@game-board-arena/game-engine';

export {
  BotAbortedError,
  BotError,
  IllegalBotMoveError,
  runBot,
  throwIfAborted,
  type AnyBot,
  type Bot,
  type BotContext,
  type RunBotOptions,
} from './bot.js';
export { createSeededRandom, pickRandom, randomInteger, type RandomSource } from './rng.js';
export { createRandomBot, type RandomBotOptions } from './random.js';
export { createMinimaxBot, type MinimaxOptions } from './minimax.js';
export {
  runBenchmark,
  type BenchCell,
  type BenchMatrix,
  type BenchmarkOptions,
  type BenchmarkResult,
} from './bench.js';
export {
  AI_DIFFICULTIES,
  AI_PROFILES,
  DEFAULT_AI_DIFFICULTY,
  createBotForDifficulty,
  isAiDifficulty,
  type AiDifficulty,
  type AiProfileOverrides,
  type DifficultyProfile,
} from './difficulty.js';

/** Returns the engine protocol version this AI package was built against. */
export function getAiInfo(): { engineProtocolVersion: number } {
  return { engineProtocolVersion: getEngineInfo().protocolVersion };
}
