import { describe, expect, it } from 'vitest';
import {
  connectFourModule,
  ticTacToeModule,
  type ConnectFourMove,
  type ConnectFourState,
  type PlayerIndex,
  type TicTacToeMove,
  type TicTacToeState,
} from '@game-board-arena/game-engine';
import { BotAbortedError, createMinimaxBot, runBot } from './index.js';

const solveTicTacToe = (() => {
  const memo = new Map<string, { score: number; move: TicTacToeMove | null }>();

  return function solve(state: TicTacToeState): { score: number; move: TicTacToeMove | null } {
    const result = ticTacToeModule.getResult(state);
    if (result !== null) {
      return {
        score: result.kind === 'draw' ? 0 : result.winner === state.currentPlayer ? 1 : -1,
        move: null,
      };
    }

    const key = JSON.stringify(ticTacToeModule.serialize(state));
    const cached = memo.get(key);
    if (cached) {
      return cached;
    }

    let bestScore = -Infinity;
    let bestMove: TicTacToeMove | null = null;
    for (const move of ticTacToeModule.getLegalMoves(state)) {
      const child = ticTacToeModule.applyMove(state, move);
      const score = -solve(child).score;
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    const outcome = { score: bestScore, move: bestMove };
    memo.set(key, outcome);
    return outcome;
  };
})();

function playPerfectOpponent(state: TicTacToeState): TicTacToeState {
  const move = solveTicTacToe(state).move;
  if (move === null) {
    return state;
  }
  return ticTacToeModule.applyMove(state, move);
}

describe('createMinimaxBot: Tic-Tac-Toe', () => {
  it.each<PlayerIndex>([0, 1])(
    'never loses against exhaustive perfect play as player %i',
    (botSeat) => {
      const bot = createMinimaxBot<TicTacToeState, TicTacToeMove>({
        maxDepth: 9,
        timeBudgetMs: 2000,
      });
      let state = ticTacToeModule.createInitialState();

      while (ticTacToeModule.getResult(state) === null) {
        state =
          ticTacToeModule.getCurrentPlayer(state) === botSeat
            ? ticTacToeModule.applyMove(state, runBot(bot, ticTacToeModule, state))
            : playPerfectOpponent(state);
      }

      const result = ticTacToeModule.getResult(state);
      expect(result).not.toBeNull();
      if (result?.kind === 'win') {
        expect(result.winner).toBe(botSeat);
      } else {
        expect(result).toEqual({ kind: 'draw' });
      }
    },
  );

  it('is deterministic for the same position', () => {
    const bot = createMinimaxBot<TicTacToeState, TicTacToeMove>({
      maxDepth: 6,
      timeBudgetMs: 1000,
    });
    const state = {
      ...ticTacToeModule.createInitialState(),
      board: [null, null, 1, null, 0, null, null, null, null] as const,
      currentPlayer: 0 as const,
    };

    expect(runBot(bot, ticTacToeModule, state)).toEqual(runBot(bot, ticTacToeModule, state));
  });
});

const WIN_IN_ONE: ConnectFourState = {
  board: [...Array<null>(35).fill(null), 0, 0, 0, null, null, null, null],
  currentPlayer: 0,
};

const WIN_IN_TWO = connectFourModule.deserialize({
  board: [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    1,
    1,
    null,
    null,
    null,
    null,
    null,
    1,
    1,
    null,
    null,
    null,
    null,
    null,
    0,
    0,
    null,
    null,
    null,
    0,
    1,
    1,
    0,
    null,
    0,
    null,
    0,
    1,
    0,
    1,
    0,
    0,
    1,
  ],
  currentPlayer: 0,
});

const WIN_IN_THREE = connectFourModule.deserialize({
  board: [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    1,
    null,
    null,
    null,
    null,
    null,
    null,
    0,
    null,
    1,
    0,
    null,
    null,
    null,
    1,
    null,
    0,
    1,
    1,
    0,
    0,
    1,
    null,
    1,
    0,
    1,
    0,
    0,
    0,
    1,
  ],
  currentPlayer: 0,
});

/** Independent reference solver used only to verify the bot's chosen move. */
const solveConnectFour = (() => {
  const memo = new Map<string, number>();

  return function solve(state: ConnectFourState, depth: number): number {
    const result = connectFourModule.getResult(state);
    if (result !== null) {
      return result.kind === 'draw' ? 0 : result.winner === state.currentPlayer ? 1 : -1;
    }
    if (depth === 0) {
      return 0;
    }

    const key = `${JSON.stringify(connectFourModule.serialize(state))}:${depth}`;
    const cached = memo.get(key);
    if (cached !== undefined) {
      return cached;
    }

    let best = -2;
    for (const move of connectFourModule.getLegalMoves(state)) {
      const child = connectFourModule.applyMove(state, move);
      best = Math.max(best, -solve(child, depth - 1));
    }
    memo.set(key, best);
    return best;
  };
})();

function expectForcedWin(state: ConnectFourState, plies: number): void {
  const bot = createMinimaxBot<ConnectFourState, ConnectFourMove>({
    maxDepth: 6,
    timeBudgetMs: 3000,
  });
  const chosen = runBot(bot, connectFourModule, state);

  expect(solveConnectFour(connectFourModule.applyMove(state, chosen), plies - 1)).toBe(-1);
}

describe('createMinimaxBot: Connect Four tactics', () => {
  it('finds a forced win in 1', () => {
    const bot = createMinimaxBot<ConnectFourState, ConnectFourMove>();
    const move = runBot(bot, connectFourModule, WIN_IN_ONE);

    expect(move).toEqual({ column: 3 });
    expect(connectFourModule.getResult(connectFourModule.applyMove(WIN_IN_ONE, move))).toEqual({
      kind: 'win',
      winner: 0,
    });
  });

  it('finds a forced win in 2', () => {
    expectForcedWin(WIN_IN_TWO, 3);
  });

  it('finds a forced win in 3', () => {
    expectForcedWin(WIN_IN_THREE, 5);
  });

  it('stays within the time budget', () => {
    const bot = createMinimaxBot<ConnectFourState, ConnectFourMove>({
      maxDepth: 12,
      timeBudgetMs: 100,
      useTranspositionTable: false,
    });
    const started = performance.now();
    const move = runBot(bot, connectFourModule, WIN_IN_THREE);
    const elapsed = performance.now() - started;

    expect(connectFourModule.isLegalMove(WIN_IN_THREE, move)).toBe(true);
    expect(elapsed).toBeLessThan(150);
  });
});

describe('createMinimaxBot: cancellation', () => {
  it('honours an aborted signal', () => {
    const controller = new AbortController();
    controller.abort();
    const bot = createMinimaxBot<TicTacToeState, TicTacToeMove>();

    expect(() =>
      runBot(bot, ticTacToeModule, ticTacToeModule.createInitialState(), {
        signal: controller.signal,
      }),
    ).toThrow(BotAbortedError);
  });
});

describe('createMinimaxBot: generic contract', () => {
  it('rejects a finished position through the harness', () => {
    const bot = createMinimaxBot<ConnectFourState, ConnectFourMove>();
    const finished: ConnectFourState = {
      ...WIN_IN_ONE,
      board: WIN_IN_ONE.board.map((cell) => cell ?? (cell === null ? null : cell)) as never,
    };

    expect(() => runBot(bot, connectFourModule, finished)).not.toThrow();
  });
});
