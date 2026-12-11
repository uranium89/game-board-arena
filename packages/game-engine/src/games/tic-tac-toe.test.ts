import { describe, expect, it } from 'vitest';
import { runGameModuleConformance } from '../conformance.js';
import { IllegalMoveError, InvalidGameStateError } from '../errors.js';
import { GameRegistry } from '../registry.js';
import type { TicTacToeCell, TicTacToeState } from './tic-tac-toe.js';
import { builtInGameModules, registerBuiltInGames, ticTacToeModule } from './index.js';

function stateFrom(board: readonly TicTacToeCell[], currentPlayer: 0 | 1 = 0): TicTacToeState {
  return { board, currentPlayer };
}

runGameModuleConformance(ticTacToeModule, {
  playouts: 1000,
  invalidMoves: [{ cell: 9 }, { cell: -1 }, { cell: 4.5 }],
});

describe('ticTacToeModule metadata', () => {
  it('describes a two-player game', () => {
    expect(ticTacToeModule).toMatchObject({
      id: 'tic-tac-toe',
      name: 'Tic-Tac-Toe',
      minPlayers: 2,
      maxPlayers: 2,
    });
    expect(ticTacToeModule.description.length).toBeGreaterThan(0);
    expect(ticTacToeModule.rules).toContain('## How to play');
    expect(ticTacToeModule.rules).toContain('**X**');
  });

  it('is included in the built-in game list', () => {
    expect(builtInGameModules.map((module) => module.id)).toContain('tic-tac-toe');
  });

  it('registers idempotently into a fresh registry', () => {
    const registry = new GameRegistry();
    registerBuiltInGames(registry);
    registerBuiltInGames(registry);

    expect(registry.list().map((module) => module.id)).toEqual(['tic-tac-toe', 'connect-four']);
  });
});

describe('ticTacToeModule initial state and moves', () => {
  it('starts empty with player 0 to move', () => {
    const state = ticTacToeModule.createInitialState();

    expect(state.board).toEqual(Array<TicTacToeCell>(9).fill(null));
    expect(state.currentPlayer).toBe(0);
    expect(ticTacToeModule.getLegalMoves(state)).toHaveLength(9);
  });

  it('returns fresh boards on every call', () => {
    const first = ticTacToeModule.createInitialState();
    const second = ticTacToeModule.createInitialState();

    expect(first.board).not.toBe(second.board);
  });

  it('applies a move immutably and alternates the player', () => {
    const initial = ticTacToeModule.createInitialState();
    const next = ticTacToeModule.applyMove(initial, { cell: 4 });

    expect(initial.board).toEqual(Array<TicTacToeCell>(9).fill(null));
    expect(next.board[4]).toBe(0);
    expect(next.currentPlayer).toBe(1);
    expect(next.board).not.toBe(initial.board);
  });

  it('rejects occupied cells, out-of-range cells, and moves after the game ends', () => {
    const state = stateFrom([0, null, null, null, null, null, null, null, null]);

    expect(() => ticTacToeModule.applyMove(state, { cell: 0 })).toThrowError(IllegalMoveError);
    expect(() => ticTacToeModule.applyMove(state, { cell: -1 })).toThrowError(IllegalMoveError);
    expect(() => ticTacToeModule.applyMove(state, { cell: 9 })).toThrowError(IllegalMoveError);

    const finished = stateFrom([0, 0, 0, 1, 1, null, null, null, null]);
    expect(ticTacToeModule.getResult(finished)).toEqual({ kind: 'win', winner: 0 });
    expect(ticTacToeModule.getLegalMoves(finished)).toEqual([]);
    expect(() => ticTacToeModule.applyMove(finished, { cell: 5 })).toThrowError(IllegalMoveError);
  });
});

describe('ticTacToeModule results', () => {
  const lines: readonly { name: string; line: readonly number[] }[] = [
    { name: 'top row', line: [0, 1, 2] },
    { name: 'middle row', line: [3, 4, 5] },
    { name: 'bottom row', line: [6, 7, 8] },
    { name: 'left column', line: [0, 3, 6] },
    { name: 'center column', line: [1, 4, 7] },
    { name: 'right column', line: [2, 5, 8] },
    { name: 'descending diagonal', line: [0, 4, 8] },
    { name: 'ascending diagonal', line: [2, 4, 6] },
  ];

  for (const { name, line } of lines) {
    it(`detects a win on the ${name}`, () => {
      const board = Array<TicTacToeCell>(9).fill(null);
      for (const index of line) {
        board[index] = 0;
      }
      expect(ticTacToeModule.getResult(stateFrom(board))).toEqual({ kind: 'win', winner: 0 });
    });
  }

  it('detects a win for player 1', () => {
    expect(ticTacToeModule.getResult(stateFrom([1, 1, 1, 0, 0, null, null, null, null]))).toEqual({
      kind: 'win',
      winner: 1,
    });
  });

  it('detects a draw on a full board with no line', () => {
    const board: TicTacToeCell[] = [0, 1, 0, 0, 1, 1, 1, 0, 0];

    expect(ticTacToeModule.getResult(stateFrom(board))).toEqual({ kind: 'draw' });
  });

  it('returns null while the game is in progress', () => {
    expect(
      ticTacToeModule.getResult(stateFrom([0, 1, null, null, null, null, null, null, null])),
    ).toBeNull();
  });
});

describe('ticTacToeModule evaluation', () => {
  it('scores terminal positions from the requested perspective', () => {
    const win = stateFrom([0, 0, 0, 1, 1, null, null, null, null]);
    const draw = stateFrom([0, 1, 0, 0, 1, 1, 1, 0, 0]);

    expect(ticTacToeModule.evaluate(win, 0)).toBe(1000);
    expect(ticTacToeModule.evaluate(win, 1)).toBe(-1000);
    expect(ticTacToeModule.evaluate(draw, 0)).toBe(0);
    expect(ticTacToeModule.evaluate(draw, 1)).toBe(0);
  });

  it('prefers owning longer open lines and is zero-sum', () => {
    const state = stateFrom([0, 0, null, 1, null, null, null, null, null]);
    const forPlayer0 = ticTacToeModule.evaluate(state, 0);
    const forPlayer1 = ticTacToeModule.evaluate(state, 1);

    expect(forPlayer0).toBeGreaterThan(0);
    expect(forPlayer0).toBe(-forPlayer1);
  });

  it('values a two-in-a-row above a single mark', () => {
    const single = stateFrom([0, null, null, null, null, null, null, null, null]);
    const double = stateFrom([0, 0, null, null, null, null, null, null, null]);

    expect(ticTacToeModule.evaluate(double, 0)).toBeGreaterThan(
      ticTacToeModule.evaluate(single, 0),
    );
  });
});

describe('ticTacToeModule serialization', () => {
  it('round-trips state', () => {
    const state = ticTacToeModule.applyMove(ticTacToeModule.createInitialState(), { cell: 3 });

    expect(ticTacToeModule.deserialize(ticTacToeModule.serialize(state))).toEqual(state);
  });

  it('rejects malformed serialized values', () => {
    expect(() => ticTacToeModule.deserialize(null)).toThrowError(InvalidGameStateError);
    expect(() => ticTacToeModule.deserialize({ board: [0], currentPlayer: 0 })).toThrowError(
      InvalidGameStateError,
    );
    expect(() =>
      ticTacToeModule.deserialize({ board: Array(9).fill(null), currentPlayer: 2 }),
    ).toThrowError(InvalidGameStateError);
    expect(() =>
      ticTacToeModule.deserialize({ board: Array(9).fill('x'), currentPlayer: 0 }),
    ).toThrowError(InvalidGameStateError);
  });
});
