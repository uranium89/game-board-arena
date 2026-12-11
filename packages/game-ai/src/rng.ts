/** Deterministic pseudo-random number generator returning values in `[0, 1)`. */
export type RandomSource = () => number;

function hashSeed(seed: number | string): number {
  const text = typeof seed === 'number' ? `number:${seed}` : `text:${seed}`;
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Creates a deterministic PRNG (mulberry32) from a number or string seed.
 *
 * The same seed always produces the same sequence, which makes bot decisions
 * reproducible in tests, benchmarks, and replays.
 */
export function createSeededRandom(seed: number | string): RandomSource {
  let state = hashSeed(seed);

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Returns an integer in `[0, maxExclusive)` from `random`. */
export function randomInteger(random: RandomSource, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError('maxExclusive must be a positive integer');
  }
  return Math.floor(random() * maxExclusive);
}

/** Picks one item uniformly from a non-empty array. */
export function pickRandom<T>(random: RandomSource, items: readonly T[]): T {
  if (items.length === 0) {
    throw new RangeError('Cannot pick from an empty array');
  }
  const item = items[randomInteger(random, items.length)];
  if (item === undefined) {
    throw new RangeError('Picked index is out of bounds');
  }
  return item;
}
