import { IllegalMoveError, InvalidGameStateError } from '../errors.js';
import { otherPlayer, type GameModule, type GameResult, type PlayerIndex } from '../types.js';

/** Stable registry identifier for Tic-Tac-Toe. */
export const TIC_TAC_TOE_ID = 'tic-tac-toe';

/**
 * A board cell: `null` when empty, otherwise the occupying player's seat.
 */
export type TicTacToeCell = PlayerIndex | null;

/** Immutable Tic-Tac-Toe position. */
export interface TicTacToeState {
  /** Nine cells in row-major order (0–8). */
  readonly board: readonly TicTacToeCell[];
  /** Seat that must move next. */
  readonly currentPlayer: PlayerIndex;
}

/** A move selects an empty cell by index. */
export interface TicTacToeMove {
  /** Row-major cell index from `0` to `8`. */
  readonly cell: number;
}

const BOARD_SIZE = 9;

/** All eight winning lines in row-major indices. */
const WINNING_LINES: readonly (readonly number[])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function isPlayerIndex(value: unknown): value is PlayerIndex {
  return value === 0 || value === 1;
}

function isBoard(value: unknown): value is readonly TicTacToeCell[] {
  return (
    Array.isArray(value) &&
    value.length === BOARD_SIZE &&
    value.every((cell) => cell === null || isPlayerIndex(cell))
  );
}

function findWinner(board: readonly TicTacToeCell[]): PlayerIndex | null {
  for (const line of WINNING_LINES) {
    const first = board[line[0] ?? -1];
    if (first === null || first === undefined) {
      continue;
    }
    if (line.every((index) => board[index] === first)) {
      return first;
    }
  }
  return null;
}

function isFull(board: readonly TicTacToeCell[]): boolean {
  return board.every((cell) => cell !== null);
}

function cloneBoard(board: readonly TicTacToeCell[]): TicTacToeCell[] {
  return board.slice();
}

function isCellIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < BOARD_SIZE;
}

function getResult(state: TicTacToeState): GameResult | null {
  const winner = findWinner(state.board);
  if (winner !== null) {
    return { kind: 'win', winner };
  }
  if (isFull(state.board)) {
    return { kind: 'draw' };
  }
  return null;
}

function isLegalMove(state: TicTacToeState, move: TicTacToeMove): boolean {
  if (!isCellIndex(move.cell)) {
    return false;
  }
  return state.board[move.cell] === null && getResult(state) === null;
}

function applyMove(state: TicTacToeState, move: TicTacToeMove): TicTacToeState {
  if (!isCellIndex(move.cell) || state.board[move.cell] !== null) {
    throw new IllegalMoveError(TIC_TAC_TOE_ID, move);
  }
  if (getResult(state) !== null) {
    throw new IllegalMoveError(TIC_TAC_TOE_ID, move, 'The game is already over');
  }
  const board = cloneBoard(state.board);
  board[move.cell] = state.currentPlayer;
  return {
    board,
    currentPlayer: otherPlayer(state.currentPlayer),
  };
}

/**
 * Tic-Tac-Toe rules module.
 *
 * Two players alternate marking empty cells on a 3×3 board. The first player
 * to own one of the eight lines wins; a full board without a line is a draw.
 * The module is pure and safe to run in the browser, a Web Worker, or on the
 * server.
 */
export const ticTacToeModule: GameModule<TicTacToeState, TicTacToeMove> = {
  id: TIC_TAC_TOE_ID,
  name: 'Tic-Tac-Toe',
  description: 'Take turns marking a 3×3 grid. Own a full row, column, or diagonal to win.',
  rules: `## Goal
Be the first player to mark three cells in a row.

## How to play
- Players take turns marking an empty cell with **X** or **O**.
- A row can be horizontal, vertical, or diagonal.
- The first player to complete a line wins.
- If all nine cells are filled without a line, the match is a draw.`,
  minPlayers: 2,
  maxPlayers: 2,

  createInitialState() {
    return {
      board: Array<TicTacToeCell>(BOARD_SIZE).fill(null),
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
    return state.board.flatMap((cell, index) => (cell === null ? [{ cell: index }] : []));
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
      return result.winner === forPlayer ? 1000 : -1000;
    }

    let score = 0;
    for (const line of WINNING_LINES) {
      let mine = 0;
      let theirs = 0;
      for (const index of line) {
        const cell = state.board[index];
        if (cell === forPlayer) {
          mine += 1;
        } else if (cell !== null) {
          theirs += 1;
        }
      }
      if (mine > 0 && theirs === 0) {
        score += 10 ** (mine - 1);
      } else if (theirs > 0 && mine === 0) {
        score -= 10 ** (theirs - 1);
      }
    }
    return score;
  },

  serialize(state) {
    return { board: cloneBoard(state.board), currentPlayer: state.currentPlayer };
  },

  deserialize(serialized) {
    if (typeof serialized !== 'object' || serialized === null) {
      throw new InvalidGameStateError(TIC_TAC_TOE_ID, 'Serialized state must be an object');
    }
    const candidate = serialized as { board?: unknown; currentPlayer?: unknown };
    if (!isBoard(candidate.board) || !isPlayerIndex(candidate.currentPlayer)) {
      throw new InvalidGameStateError(TIC_TAC_TOE_ID);
    }
    return { board: cloneBoard(candidate.board), currentPlayer: candidate.currentPlayer };
  },
};
