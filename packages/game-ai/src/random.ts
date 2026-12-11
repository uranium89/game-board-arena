import type { GameModule } from '@game-board-arena/game-engine';
import { BotError, throwIfAborted, type Bot, type BotContext } from './bot.js';
import { createSeededRandom, pickRandom } from './rng.js';

/** Options for {@link createRandomBot}. */
export interface RandomBotOptions {
  /**
   * Seed used to derive each decision. The RNG is re-derived from the seed and
   * the serialized position, so the same seed and position always produce the
   * same move.
   */
  readonly seed?: number | string;
  /** Overrides the default bot identifier. */
  readonly id?: string;
  /** Overrides the default display name. */
  readonly name?: string;
}

/**
 * Creates a bot that picks a uniformly random legal move.
 *
 * The bot is generic over any {@link GameModule}. Decisions are reproducible:
 * the uniform choice is derived from `seed` plus the serialized state, never
 * from ambient randomness or time.
 */
export function createRandomBot<State, Move>(options: RandomBotOptions = {}): Bot<State, Move> {
  const seed = options.seed ?? 'random-bot';

  return {
    id: options.id ?? 'random',
    name: options.name ?? 'Random bot',

    chooseMove({ module, state, signal }: BotContext<State, Move>): Move {
      throwIfAborted(signal);

      const moves = module.getLegalMoves(state);
      if (moves.length === 0) {
        throw new BotError('Random bot cannot move without legal moves');
      }

      const random = createSeededRandom(decisionSeed(seed, module, state));
      return pickRandom(random, moves);
    },
  };
}

function decisionSeed<State, Move>(
  seed: number | string,
  module: GameModule<State, Move>,
  state: State,
): string {
  return `${typeof seed}:${String(seed)}:${JSON.stringify(module.serialize(state))}`;
}
