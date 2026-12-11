import { describe, expect, it } from 'vitest';
import {
  checkGameModuleConformance,
  deepEqual,
  runGameModuleConformance,
  type ConformanceReport,
} from './conformance.js';
import { IllegalMoveError } from './errors.js';
import { otherPlayer, type GameModule, type PlayerIndex } from './types.js';

interface RaceState {
  readonly total: number;
  readonly currentPlayer: PlayerIndex;
}

interface RaceMove {
  readonly add: 1;
}

const TARGET = 5;

function createRaceModule(
  overrides: Partial<GameModule<RaceState, RaceMove>> = {},
): GameModule<RaceState, RaceMove> {
  const base: GameModule<RaceState, RaceMove> = {
    id: 'race-to-five',
    name: 'Race to Five',
    description: 'Both players add one until the total reaches five.',
    rules: '## Rules\n- Add one until the total reaches five.',
    minPlayers: 2,
    maxPlayers: 2,
    createInitialState: () => ({ total: 0, currentPlayer: 0 }),
    getCurrentPlayer: (state) => state.currentPlayer,
    getLegalMoves: (state) => (state.total >= TARGET ? [] : [{ add: 1 }]),
    isLegalMove: (_state, move) => move.add === 1,
    applyMove: (state, move) => {
      if (move.add !== 1) {
        throw new IllegalMoveError('race-to-five', move);
      }
      return {
        total: state.total + 1,
        currentPlayer: otherPlayer(state.currentPlayer),
      };
    },
    getResult: (state) =>
      state.total >= TARGET ? { kind: 'win', winner: otherPlayer(state.currentPlayer) } : null,
    evaluate: (state, forPlayer) => (state.currentPlayer === forPlayer ? 1 : -1) * state.total,
    serialize: (state) => ({ total: state.total, currentPlayer: state.currentPlayer }),
    deserialize: (value) => {
      if (
        typeof value !== 'object' ||
        value === null ||
        typeof (value as RaceState).total !== 'number' ||
        typeof (value as RaceState).currentPlayer !== 'number'
      ) {
        throw new Error('invalid state');
      }
      const candidate = value as RaceState;
      return { total: candidate.total, currentPlayer: candidate.currentPlayer };
    },
  };

  return { ...base, ...overrides };
}

function codes(report: ConformanceReport): string[] {
  return report.violations.map((violation) => violation.code);
}

// Running the exported wrapper at module scope proves it registers a passing
// suite through the public API.
runGameModuleConformance(createRaceModule(), {
  playouts: 25,
  invalidMoves: [{ add: 2 }],
});

describe('checkGameModuleConformance', () => {
  it('accepts a well-behaved module and honors the playout count', () => {
    const report = checkGameModuleConformance(createRaceModule(), {
      playouts: 50,
      invalidMoves: [{ add: 2 }, { add: 0 }],
    });

    expect(report).toMatchObject({ gameId: 'race-to-five', playouts: 50, ok: true });
    expect(report.violations).toEqual([]);
  });

  it('runs the documented 1000 seeded playouts by default', () => {
    const report = checkGameModuleConformance(createRaceModule());

    expect(report.playouts).toBe(1000);
    expect(report.ok).toBe(true);
  });

  it('is deterministic for a fixed seed', () => {
    const first = checkGameModuleConformance(createRaceModule(), { playouts: 40, seed: 7 });
    const second = checkGameModuleConformance(createRaceModule(), { playouts: 40, seed: 7 });

    expect(second).toEqual(first);
  });

  it('detects invalid metadata', () => {
    const report = checkGameModuleConformance(createRaceModule({ id: 'Bad_ID' }));

    expect(codes(report)).toContain('INVALID_METADATA');
  });

  it('detects a terminal initial state', () => {
    const report = checkGameModuleConformance(
      createRaceModule({ getResult: () => ({ kind: 'draw' }) }),
      { playouts: 1 },
    );

    expect(codes(report)).toContain('INITIAL_RESULT');
  });

  it('detects a non-deterministic initial state', () => {
    let calls = 0;
    const report = checkGameModuleConformance(
      createRaceModule({
        createInitialState: () => {
          calls += 1;
          return { total: calls % 2, currentPlayer: 0 };
        },
      }),
      { playouts: 1 },
    );

    expect(codes(report)).toContain('NON_DETERMINISTIC_INITIAL_STATE');
  });

  it('detects a non-deterministic applyMove', () => {
    let calls = 0;
    const base = createRaceModule();
    const report = checkGameModuleConformance(
      createRaceModule({
        applyMove: (state, move) => {
          calls += 1;
          const next = base.applyMove(state, move);
          return { ...next, total: next.total + (calls % 2) };
        },
      }),
      { playouts: 2 },
    );

    expect(codes(report)).toContain('NON_DETERMINISTIC_APPLY_MOVE');
  });

  it('detects input mutation', () => {
    const report = checkGameModuleConformance(
      createRaceModule({
        applyMove: (state) => {
          const mutable = state as { total: number; currentPlayer: PlayerIndex };
          mutable.total += 1;
          mutable.currentPlayer = otherPlayer(mutable.currentPlayer);
          return mutable;
        },
      }),
      { playouts: 1 },
    );

    expect(codes(report)).toContain('MUTATED_INPUT');
  });

  it('detects duplicate legal moves', () => {
    const report = checkGameModuleConformance(
      createRaceModule({ getLegalMoves: () => [{ add: 1 }, { add: 1 }] }),
      { playouts: 1 },
    );

    expect(codes(report)).toContain('DUPLICATE_LEGAL_MOVE');
  });

  it('detects legal moves that applyMove rejects', () => {
    const report = checkGameModuleConformance(
      createRaceModule({
        applyMove: () => {
          throw new Error('nope');
        },
      }),
      { playouts: 1 },
    );

    expect(codes(report)).toContain('INVALID_LEGAL_MOVE');
  });

  it('detects illegal moves that are accepted', () => {
    const report = checkGameModuleConformance(
      createRaceModule({
        isLegalMove: () => true,
        applyMove: (state) => ({ ...state, total: state.total + 1 }),
      }),
      { playouts: 1, invalidMoves: [{ add: 2 }] },
    );

    expect(codes(report)).toContain('ILLEGAL_MOVE_ACCEPTED');
  });

  it('detects invalid moves rejected with the wrong error type', () => {
    const report = checkGameModuleConformance(
      createRaceModule({
        applyMove: (state, move) => {
          if (move.add !== 1) {
            throw new Error('bad move');
          }
          return { total: state.total + 1, currentPlayer: otherPlayer(state.currentPlayer) };
        },
      }),
      { playouts: 1, invalidMoves: [{ add: 2 }] },
    );

    expect(codes(report)).toContain('ILLEGAL_MOVE_ACCEPTED');
  });

  it('detects lossy serialization', () => {
    const report = checkGameModuleConformance(createRaceModule({ serialize: () => ({}) }), {
      playouts: 1,
    });

    expect(codes(report)).toContain('SERIALIZATION_ROUNDTRIP');
  });

  it('detects a stuck position', () => {
    const report = checkGameModuleConformance(createRaceModule({ getLegalMoves: () => [] }), {
      playouts: 1,
    });

    expect(codes(report)).toContain('STUCK_POSITION');
  });

  it('detects broken turn progression', () => {
    const report = checkGameModuleConformance(
      createRaceModule({
        applyMove: (state, move) => {
          if (move.add !== 1) {
            throw new IllegalMoveError('race-to-five', move);
          }
          return { total: state.total + 1, currentPlayer: state.currentPlayer };
        },
      }),
      { playouts: 1 },
    );

    expect(codes(report)).toContain('TURN_PROGRESSION');
  });

  it('detects playouts that never finish', () => {
    const report = checkGameModuleConformance(createRaceModule(), {
      playouts: 1,
      maxPlies: 2,
    });

    expect(codes(report)).toContain('PLAYOUT_DID_NOT_TERMINATE');
  });

  it('reports the first error thrown by applyMove during a playout', () => {
    let calls = 0;
    const base = createRaceModule();
    const report = checkGameModuleConformance(
      createRaceModule({
        applyMove: (state, move) => {
          calls += 1;
          if (calls > 1) {
            throw new Error('exploded');
          }
          return base.applyMove(state, move);
        },
      }),
      { playouts: 1 },
    );

    expect(codes(report)).toContain('PLAYOUT_THREW');
  });
});

describe('deepEqual', () => {
  it('compares primitives, arrays, objects, and NaN', () => {
    expect(deepEqual(1, 1)).toBe(true);
    expect(deepEqual(NaN, NaN)).toBe(true);
    expect(deepEqual([1, { a: 2 }], [1, { a: 2 }])).toBe(true);
    expect(deepEqual([1, { a: 2 }], [1, { a: 3 }])).toBe(false);
    expect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(deepEqual('1', 1)).toBe(false);
  });
});
