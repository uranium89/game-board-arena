import { describe, expect, it } from 'vitest';
import { runGameModuleConformance } from '../conformance.js';
import { IllegalMoveError, InvalidGameStateError } from '../errors.js';
import { GameRegistry } from '../registry.js';
import {
  CONNECT_FOUR_CELLS,
  CONNECT_FOUR_COLUMNS,
  CONNECT_FOUR_ROWS,
  connectFourModule,
  type ConnectFourCell,
  type ConnectFourState,
} from './connect-four.js';
import { builtInGameModules, registerBuiltInGames } from './index.js';

function emptyBoard(): ConnectFourCell[] {
  return Array<ConnectFourCell>(CONNECT_FOUR_CELLS).fill(null);
}

function indexOf(row: number, column: number): number {
  return row * CONNECT_FOUR_COLUMNS + column;
}

function stateFromBoard(board: readonly ConnectFourCell[]): ConnectFourState {
  return { board: board.slice(), currentPlayer: 0 };
}

function boardWith(
  placements: readonly (readonly [row: number, column: number, player: 0 | 1])[],
): ConnectFourState {
  const board = emptyBoard();
  for (const [row, column, player] of placements) {
    board[indexOf(row, column)] = player;
  }
  return stateFromBoard(board);
}

runGameModuleConformance(connectFourModule, {
  playouts: 1000,
  invalidMoves: [{ column: 7 }, { column: -1 }, { column: 2.5 }],
});

describe('connectFourModule metadata', () => {
  it('describes a 7x6 two-player game', () => {
    expect(connectFourModule).toMatchObject({
      id: 'connect-four',
      name: 'Connect Four',
      minPlayers: 2,
      maxPlayers: 2,
    });
    expect(CONNECT_FOUR_ROWS).toBe(6);
    expect(CONNECT_FOUR_COLUMNS).toBe(7);
    expect(CONNECT_FOUR_CELLS).toBe(42);
    expect(connectFourModule.rules).toContain('## How to play');
    expect(connectFourModule.rules).toContain('four discs');
  });

  it('is included in the built-in game list', () => {
    expect(builtInGameModules.map((module) => module.id)).toEqual(['tic-tac-toe', 'connect-four']);
  });

  it('registers idempotently into a fresh registry', () => {
    const registry = new GameRegistry();
    registerBuiltInGames(registry);
    registerBuiltInGames(registry);

    expect(registry.list().map((module) => module.id)).toEqual(['tic-tac-toe', 'connect-four']);
  });
});

describe('connectFourModule gravity and legal moves', () => {
  it('starts empty with seven legal columns', () => {
    const state = connectFourModule.createInitialState();

    expect(state.board).toHaveLength(42);
    expect(state.board.every((cell) => cell === null)).toBe(true);
    expect(connectFourModule.getLegalMoves(state)).toEqual(
      Array.from({ length: 7 }, (_, column) => ({ column })),
    );
  });

  it('stacks discs at the lowest empty row in a column', () => {
    const first = connectFourModule.applyMove(connectFourModule.createInitialState(), {
      column: 3,
    });
    const second = connectFourModule.applyMove(first, { column: 3 });

    expect(first.board[indexOf(5, 3)]).toBe(0);
    expect(second.board[indexOf(5, 3)]).toBe(0);
    expect(second.board[indexOf(4, 3)]).toBe(1);
    expect(second.currentPlayer).toBe(0);
  });

  it('does not mutate the input state', () => {
    const initial = connectFourModule.createInitialState();
    const next = connectFourModule.applyMove(initial, { column: 0 });

    expect(initial.board.every((cell) => cell === null)).toBe(true);
    expect(next.board[indexOf(5, 0)]).toBe(0);
    expect(next.board).not.toBe(initial.board);
  });

  it('rejects full columns and out-of-range columns', () => {
    let state = connectFourModule.createInitialState();
    for (let move = 0; move < 6; move += 1) {
      state = connectFourModule.applyMove(state, { column: 0 });
    }

    expect(state.board[indexOf(0, 0)]).not.toBeNull();
    expect(connectFourModule.getLegalMoves(state)).not.toContainEqual({ column: 0 });
    expect(() => connectFourModule.applyMove(state, { column: 0 })).toThrowError(IllegalMoveError);
    expect(() => connectFourModule.applyMove(state, { column: 7 })).toThrowError(IllegalMoveError);
    expect(() => connectFourModule.applyMove(state, { column: -1 })).toThrowError(IllegalMoveError);
  });

  it('rejects moves after the game ends', () => {
    const won = boardWith([
      [5, 0, 0],
      [5, 1, 0],
      [5, 2, 0],
      [5, 3, 0],
    ]);

    expect(connectFourModule.getResult(won)).toEqual({ kind: 'win', winner: 0 });
    expect(connectFourModule.getLegalMoves(won)).toEqual([]);
    expect(() => connectFourModule.applyMove(won, { column: 4 })).toThrowError(IllegalMoveError);
  });
});

describe('connectFourModule win detection', () => {
  const cases: readonly {
    name: string;
    placements: readonly (readonly [number, number, 0 | 1])[];
  }[] = [
    {
      name: 'horizontal bottom row',
      placements: [
        [5, 0, 0],
        [5, 1, 0],
        [5, 2, 0],
        [5, 3, 0],
      ],
    },
    {
      name: 'horizontal middle row',
      placements: [
        [3, 1, 1],
        [3, 2, 1],
        [3, 3, 1],
        [3, 4, 1],
      ],
    },
    {
      name: 'vertical column',
      placements: [
        [2, 2, 0],
        [3, 2, 0],
        [4, 2, 0],
        [5, 2, 0],
      ],
    },
    {
      name: 'descending diagonal',
      placements: [
        [2, 0, 1],
        [3, 1, 1],
        [4, 2, 1],
        [5, 3, 1],
      ],
    },
    {
      name: 'ascending diagonal',
      placements: [
        [2, 3, 0],
        [3, 2, 0],
        [4, 1, 0],
        [5, 0, 0],
      ],
    },
  ];

  for (const { name, placements } of cases) {
    it(`detects four in a row: ${name}`, () => {
      const expectedWinner = placements[0]?.[2];
      expect(connectFourModule.getResult(boardWith(placements))).toEqual({
        kind: 'win',
        winner: expectedWinner,
      });
    });
  }

  it('does not declare a win for only three connected discs', () => {
    const state = boardWith([
      [5, 0, 0],
      [5, 1, 0],
      [5, 2, 0],
    ]);

    expect(connectFourModule.getResult(state)).toBeNull();
  });

  it('detects a draw on a full board without four in a row', () => {
    const board = emptyBoard();
    for (let row = 0; row < CONNECT_FOUR_ROWS; row += 1) {
      for (let column = 0; column < CONNECT_FOUR_COLUMNS; column += 1) {
        board[indexOf(row, column)] = ((Math.floor(row / 2) + column) % 2) as 0 | 1;
      }
    }
    const state = stateFromBoard(board);

    expect(board.every((cell) => cell !== null)).toBe(true);
    expect(connectFourModule.getResult(state)).toEqual({ kind: 'draw' });
  });
});

describe('connectFourModule evaluation', () => {
  it('scores terminal positions from the requested perspective', () => {
    const win = boardWith([
      [5, 0, 0],
      [5, 1, 0],
      [5, 2, 0],
      [5, 3, 0],
    ]);

    expect(connectFourModule.evaluate(win, 0)).toBe(1_000_000);
    expect(connectFourModule.evaluate(win, 1)).toBe(-1_000_000);
  });

  it('rewards centre control', () => {
    const centreForPlayer1 = boardWith([[5, 3, 1]]);
    const centreForPlayer0 = boardWith([[5, 3, 0]]);

    expect(connectFourModule.evaluate(centreForPlayer1, 0)).toBeLessThan(0);
    expect(connectFourModule.evaluate(centreForPlayer0, 0)).toBeGreaterThan(0);
  });

  it('rewards an open three above an open two', () => {
    const openTwo = boardWith([
      [5, 0, 0],
      [5, 1, 0],
    ]);
    const openThree = boardWith([
      [5, 0, 0],
      [5, 1, 0],
      [5, 2, 0],
    ]);

    expect(connectFourModule.evaluate(openThree, 0)).toBeGreaterThan(
      connectFourModule.evaluate(openTwo, 0),
    );
  });

  it('is zero-sum for both players', () => {
    const state = boardWith([
      [5, 0, 0],
      [5, 1, 1],
      [4, 1, 0],
      [3, 3, 1],
      [5, 6, 0],
    ]);

    expect(connectFourModule.evaluate(state, 0)).toBe(-connectFourModule.evaluate(state, 1));
  });
});

describe('connectFourModule serialization', () => {
  it('round-trips state', () => {
    const state = connectFourModule.applyMove(connectFourModule.createInitialState(), {
      column: 6,
    });

    expect(connectFourModule.deserialize(connectFourModule.serialize(state))).toEqual(state);
  });

  it('rejects malformed serialized values', () => {
    expect(() => connectFourModule.deserialize(null)).toThrowError(InvalidGameStateError);
    expect(() => connectFourModule.deserialize({ board: [], currentPlayer: 0 })).toThrowError(
      InvalidGameStateError,
    );
    expect(() =>
      connectFourModule.deserialize({ board: emptyBoard(), currentPlayer: 3 }),
    ).toThrowError(InvalidGameStateError);
  });
});
