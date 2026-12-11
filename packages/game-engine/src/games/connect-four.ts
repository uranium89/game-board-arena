import { IllegalMoveError, InvalidGameStateError } from '../errors.js';
import { otherPlayer, type GameModule, type GameResult, type PlayerIndex } from '../types.js';

/** Stable registry identifier for Connect Four. */
export const CONNECT_FOUR_ID = 'connect-four';

/** Number of rows on the board. */
export const CONNECT_FOUR_ROWS = 6;

/** Number of columns on the board. */
export const CONNECT_FOUR_COLUMNS = 7;

/** Total number of cells on the board. */
export const CONNECT_FOUR_CELLS = CONNECT_FOUR_ROWS * CONNECT_FOUR_COLUMNS;

/** A board cell: `null` when empty, otherwise the occupying player's seat. */
export type ConnectFourCell = PlayerIndex | null;

/** Immutable Connect Four position, stored in row-major order. */
export interface ConnectFourState {
  /** 42 cells in row-major order; row `0` is the top row. */
  readonly board: readonly ConnectFourCell[];
  /** Seat that must move next. */
  readonly currentPlayer: PlayerIndex;
}

/** A move drops a disc into a column. */
export interface ConnectFourMove {
  /** Column index from `0` to `6`. */
  readonly column: number;
}

const COLUMNS: readonly number[] = Array.from(
  { length: CONNECT_FOUR_COLUMNS },
  (_, index) => index,
);

const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

const CENTER_COLUMN = 3;

function isPlayerIndex(value: unknown): value is PlayerIndex {
  return value === 0 || value === 1;
}

function isBoard(value: unknown): value is readonly ConnectFourCell[] {
  return (
    Array.isArray(value) &&
    value.length === CONNECT_FOUR_CELLS &&
    value.every((cell) => cell === null || isPlayerIndex(cell))
  );
}

function isColumn(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < CONNECT_FOUR_COLUMNS
  );
}

function indexOf(row: number, column: number): number {
  return row * CONNECT_FOUR_COLUMNS + column;
}

function inBounds(row: number, column: number): boolean {
  return row >= 0 && row < CONNECT_FOUR_ROWS && column >= 0 && column < CONNECT_FOUR_COLUMNS;
}

function cellAt(
  board: readonly ConnectFourCell[],
  row: number,
  column: number,
): ConnectFourCell | undefined {
  if (!inBounds(row, column)) {
    return undefined;
  }
  return board[indexOf(row, column)];
}

function cloneBoard(board: readonly ConnectFourCell[]): ConnectFourCell[] {
  return board.slice();
}

/** Returns the lowest empty row in a column, or `null` when the column is full. */
function landingRow(board: readonly ConnectFourCell[], column: number): number | null {
  for (let row = CONNECT_FOUR_ROWS - 1; row >= 0; row -= 1) {
    if (board[indexOf(row, column)] === null) {
      return row;
    }
  }
  return null;
}

function findWinner(board: readonly ConnectFourCell[]): PlayerIndex | null {
  for (let row = 0; row < CONNECT_FOUR_ROWS; row += 1) {
    for (let column = 0; column < CONNECT_FOUR_COLUMNS; column += 1) {
      const start = board[indexOf(row, column)];
      if (start === null || start === undefined) {
        continue;
      }
      for (const [rowStep, columnStep] of DIRECTIONS) {
        let connected = 1;
        for (let step = 1; step < 4; step += 1) {
          if (cellAt(board, row + rowStep * step, column + columnStep * step) !== start) {
            break;
          }
          connected += 1;
        }
        if (connected === 4) {
          return start;
        }
      }
    }
  }
  return null;
}

function isFull(board: readonly ConnectFourCell[]): boolean {
  return board.every((cell) => cell !== null);
}

function getResult(state: ConnectFourState): GameResult | null {
  const winner = findWinner(state.board);
  if (winner !== null) {
    return { kind: 'win', winner };
  }
  if (isFull(state.board)) {
    return { kind: 'draw' };
  }
  return null;
}

function isLegalMove(state: ConnectFourState, move: ConnectFourMove): boolean {
  if (!isColumn(move.column)) {
    return false;
  }
  return landingRow(state.board, move.column) !== null && getResult(state) === null;
}

function applyMove(state: ConnectFourState, move: ConnectFourMove): ConnectFourState {
  if (!isColumn(move.column)) {
    throw new IllegalMoveError(CONNECT_FOUR_ID, move);
  }
  if (getResult(state) !== null) {
    throw new IllegalMoveError(CONNECT_FOUR_ID, move, 'The game is already over');
  }
  const row = landingRow(state.board, move.column);
  if (row === null) {
    throw new IllegalMoveError(CONNECT_FOUR_ID, move, `Column ${move.column} is full`);
  }
  const board = cloneBoard(state.board);
  board[indexOf(row, move.column)] = state.currentPlayer;
  return { board, currentPlayer: otherPlayer(state.currentPlayer) };
}

/** All 4-cell windows used by the positional heuristic. */
function collectWindows(): readonly (readonly number[])[] {
  const windows: number[][] = [];
  for (let row = 0; row < CONNECT_FOUR_ROWS; row += 1) {
    for (let column = 0; column < CONNECT_FOUR_COLUMNS; column += 1) {
      for (const [rowStep, columnStep] of DIRECTIONS) {
        const endRow = row + rowStep * 3;
        const endColumn = column + columnStep * 3;
        if (!inBounds(endRow, endColumn)) {
          continue;
        }
        windows.push([
          indexOf(row, column),
          indexOf(row + rowStep, column + columnStep),
          indexOf(row + rowStep * 2, column + columnStep * 2),
          indexOf(row + rowStep * 3, column + columnStep * 3),
        ]);
      }
    }
  }
  return windows;
}

const WINDOWS = collectWindows();

/**
 * Connect Four rules module.
 *
 * Two players alternate dropping discs into seven columns. The first player to
 * connect four discs horizontally, vertically, or diagonally wins; a full board
 * without a connection is a draw. Column gravity is resolved by the module, so
 * a move only names the column and never a row.
 */
export const connectFourModule: GameModule<ConnectFourState, ConnectFourMove> = {
  id: CONNECT_FOUR_ID,
  name: 'Connect Four',
  description: 'Drop discs into a 7×6 grid and connect four in a row before your opponent.',
  rules: `## Goal
Be the first player to connect four discs in a line.

## How to play
- Players take turns dropping a disc into one of the seven columns.
- A disc falls to the lowest empty row in the chosen column.
- Connect four discs horizontally, vertically, or diagonally to win.
- If the board fills without a connection, the match is a draw.`,
  minPlayers: 2,
  maxPlayers: 2,

  createInitialState() {
    return {
      board: Array<ConnectFourCell>(CONNECT_FOUR_CELLS).fill(null),
      currentPlayer: 0,
    };
  },

  getCurrentPlayer(state) {
    return state.currentPlayer;
  },

  getLegalMoves(state) {
    if (getResult(state) !== null) {
      return [];
    }
    return COLUMNS.filter((column) => landingRow(state.board, column) !== null).map((column) => ({
      column,
    }));
  },

  isLegalMove,

  applyMove,

  getResult,

  evaluate(state, forPlayer) {
    const result = getResult(state);
    if (result !== null) {
      if (result.kind === 'draw') {
        return 0;
      }
      return result.winner === forPlayer ? 1_000_000 : -1_000_000;
    }

    let score = 0;
    for (const window of WINDOWS) {
      let mine = 0;
      let theirs = 0;
      for (const index of window) {
        const cell = state.board[index];
        if (cell === forPlayer) {
          mine += 1;
        } else if (cell !== null) {
          theirs += 1;
        }
      }
      if (mine > 0 && theirs === 0) {
        score += [0, 1, 10, 50][mine] ?? 0;
      } else if (theirs > 0 && mine === 0) {
        score -= [0, 1, 10, 50][theirs] ?? 0;
      }
    }

    for (let row = 0; row < CONNECT_FOUR_ROWS; row += 1) {
      const cell = state.board[indexOf(row, CENTER_COLUMN)];
      if (cell === forPlayer) {
        score += 3;
      } else if (cell !== null) {
        score -= 3;
      }
    }

    return score;
  },

  serialize(state) {
    return { board: cloneBoard(state.board), currentPlayer: state.currentPlayer };
  },

  deserialize(serialized) {
    if (typeof serialized !== 'object' || serialized === null) {
      throw new InvalidGameStateError(CONNECT_FOUR_ID, 'Serialized state must be an object');
    }
    const candidate = serialized as { board?: unknown; currentPlayer?: unknown };
    if (!isBoard(candidate.board) || !isPlayerIndex(candidate.currentPlayer)) {
      throw new InvalidGameStateError(CONNECT_FOUR_ID);
    }
    return { board: cloneBoard(candidate.board), currentPlayer: candidate.currentPlayer };
  },
};
