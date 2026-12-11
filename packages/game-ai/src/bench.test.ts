import { describe, expect, it } from 'vitest';
import { runBenchmark } from './index.js';

describe('runBenchmark', () => {
  it('is deterministic for a fixed seed', () => {
    const first = runBenchmark({
      seed: 'deterministic',
      gamesPerPair: 2,
      gameIds: ['tic-tac-toe'],
    });
    const second = runBenchmark({
      seed: 'deterministic',
      gamesPerPair: 2,
      gameIds: ['tic-tac-toe'],
    });

    expect(first.matrix).toEqual(second.matrix);
    expect(first.hardVsEasyWinRate).toBe(second.hardVsEasyWinRate);
  });

  it('reports a win-rate matrix and at least 90% for Hard vs Easy', () => {
    const result = runBenchmark({
      seed: 'arena-check',
      gamesPerPair: 4,
      gameIds: ['tic-tac-toe', 'connect-four'],
    });

    expect(result.gameIds).toEqual(['tic-tac-toe', 'connect-four']);
    expect(result.matrix['tic-tac-toe']?.['hard']?.['easy']).toBeDefined();
    expect(result.hardVsEasyWinRate).toBeGreaterThanOrEqual(0.9);
    expect(result.durationMs).toBeLessThan(120_000);
  }, 120_000);
});
