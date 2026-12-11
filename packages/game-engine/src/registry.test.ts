import { describe, expect, it } from 'vitest';
import {
  DuplicateGameIdError,
  GameRegistry,
  IllegalMoveError,
  InvalidGameStateError,
  UnknownGameError,
  cloneState,
  getGame,
  hasGame,
  listGames,
  otherPlayer,
  registerGame,
  type GameModule,
  type PlayerIndex,
} from './index.js';

interface CounterState {
  readonly count: number;
  readonly currentPlayer: PlayerIndex;
}

interface CounterMove {
  readonly add: 1;
}

function createCounterModule(id = 'counter'): GameModule<CounterState, CounterMove> {
  return {
    id,
    name: 'Counter',
    description: 'Counts to three.',
    rules: '## Rules\n- Add one until the total reaches three.',
    minPlayers: 2,
    maxPlayers: 2,
    createInitialState: () => ({ count: 0, currentPlayer: 0 }),
    getCurrentPlayer: (state) => state.currentPlayer,
    getLegalMoves: () => [{ add: 1 }],
    isLegalMove: (_state, move) => move.add === 1,
    applyMove: (state, move) => {
      if (move.add !== 1) {
        throw new IllegalMoveError(id, move);
      }
      return { count: state.count + 1, currentPlayer: otherPlayer(state.currentPlayer) };
    },
    getResult: (state) =>
      state.count >= 3 ? { kind: 'win', winner: otherPlayer(state.currentPlayer) } : null,
    evaluate: (state, forPlayer) => (state.currentPlayer === forPlayer ? 1 : -1) * state.count,
    serialize: (state) => ({ count: state.count, currentPlayer: state.currentPlayer }),
    deserialize: (value) => {
      if (
        typeof value !== 'object' ||
        value === null ||
        typeof (value as CounterState).count !== 'number'
      ) {
        throw new InvalidGameStateError(id);
      }
      const candidate = value as CounterState;
      return { count: candidate.count, currentPlayer: candidate.currentPlayer };
    },
  };
}

describe('GameRegistry', () => {
  it('registers, looks up, and lists modules in registration order', () => {
    const registry = new GameRegistry();
    const first = createCounterModule('first');
    const second = createCounterModule('second');

    registry.register(first);
    registry.register(second);

    expect(registry.size).toBe(2);
    expect(registry.has('first')).toBe(true);
    expect(registry.has('missing')).toBe(false);
    expect(registry.get('first')).toBe(first);
    expect(registry.list()).toEqual([first, second]);
  });

  it('returns an immutable snapshot from list()', () => {
    const registry = new GameRegistry();
    registry.register(createCounterModule('only'));
    const snapshot = registry.list();

    expect(snapshot).toHaveLength(1);
    registry.register(createCounterModule('other'));
    expect(snapshot).toHaveLength(1);
  });

  it('rejects duplicate ids with a typed error', () => {
    const registry = new GameRegistry();
    registry.register(createCounterModule('duplicate'));

    let caught: unknown;
    try {
      registry.register(createCounterModule('duplicate'));
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(DuplicateGameIdError);
    expect(caught).toMatchObject({ code: 'DUPLICATE_GAME_ID', gameId: 'duplicate' });
  });

  it('rejects unknown lookups with a typed error', () => {
    const registry = new GameRegistry();

    let caught: unknown;
    try {
      registry.get('missing');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(UnknownGameError);
    expect(caught).toMatchObject({ code: 'UNKNOWN_GAME', gameId: 'missing' });
  });
});

describe('process-wide registry helpers', () => {
  it('registerGame, getGame, hasGame, and listGames operate on the shared registry', () => {
    const module = createCounterModule('global-counter');

    registerGame(module);

    expect(hasGame('global-counter')).toBe(true);
    expect(getGame('global-counter')).toBe(module);
    expect(listGames()).toContain(module);
  });

  it('surfaces duplicate ids through registerGame', () => {
    registerGame(createCounterModule('global-duplicate'));
    expect(() => registerGame(createCounterModule('global-duplicate'))).toThrow(
      DuplicateGameIdError,
    );
  });
});

describe('game module primitives', () => {
  it('serializes and restores state', () => {
    const module = createCounterModule();
    const state = module.applyMove(module.createInitialState(), { add: 1 });

    expect(module.deserialize(module.serialize(state))).toEqual(state);
  });

  it('throws a typed IllegalMoveError for rejected moves', () => {
    const module = createCounterModule('illegal-check');
    const illegalMove = { add: 2 } as unknown as CounterMove;

    expect(() => module.applyMove(module.createInitialState(), illegalMove)).toThrowError(
      IllegalMoveError,
    );
  });

  it('does not mutate the previous state', () => {
    const module = createCounterModule();
    const initial = module.createInitialState();
    const next = module.applyMove(initial, { add: 1 });

    expect(initial).toEqual({ count: 0, currentPlayer: 0 });
    expect(next).toEqual({ count: 1, currentPlayer: 1 });
  });

  it('alternates the current player and reports a result at the end', () => {
    const module = createCounterModule();
    let state = module.createInitialState();

    expect(module.getCurrentPlayer(state)).toBe(0);
    state = module.applyMove(state, { add: 1 });
    expect(module.getCurrentPlayer(state)).toBe(1);
    state = module.applyMove(state, { add: 1 });
    expect(module.getCurrentPlayer(state)).toBe(0);
    state = module.applyMove(state, { add: 1 });

    expect(module.getResult(state)).toEqual({ kind: 'win', winner: 0 });
  });

  it('scopes evaluate() to the requested player', () => {
    const module = createCounterModule();
    const state = module.applyMove(module.createInitialState(), { add: 1 });

    expect(module.evaluate(state, 1)).toBeGreaterThan(0);
    expect(module.evaluate(state, 0)).toBeLessThan(0);
  });
});

describe('utilities', () => {
  it('otherPlayer flips seats', () => {
    expect(otherPlayer(0)).toBe(1);
    expect(otherPlayer(1)).toBe(0);
  });

  it('cloneState returns an equal but detached value', () => {
    const original = { nested: { value: 1 }, list: [1, 2] };
    const clone = cloneState(original);

    expect(clone).toEqual(original);
    expect(clone).not.toBe(original);
    expect(clone.nested).not.toBe(original.nested);
    expect(clone.list).not.toBe(original.list);
  });
});
