import { describe, expect, it } from 'vitest';
import {
  connectFourModule,
  ticTacToeModule,
  type ConnectFourMove,
  type ConnectFourState,
  type TicTacToeMove,
  type TicTacToeState,
} from '@game-board-arena/game-engine';
import { createRandomBot, runBot } from './index.js';

describe('createRandomBot', () => {
  it('produces the same move for the same seed and position', () => {
    const state = ticTacToeModule.createInitialState();
    const bot = createRandomBot<TicTacToeState, TicTacToeMove>({ seed: 42 });

    expect(runBot(bot, ticTacToeModule, state)).toEqual(runBot(bot, ticTacToeModule, state));
  });

  it('works with any game module', () => {
    const state = connectFourModule.createInitialState();
    const bot = createRandomBot<ConnectFourState, ConnectFourMove>({ seed: 7 });
    const move = runBot(bot, connectFourModule, state);

    expect(connectFourModule.isLegalMove(state, move)).toBe(true);
  });

  it('only returns legal moves across a seeded playout', () => {
    const bot = createRandomBot<TicTacToeState, TicTacToeMove>({ seed: 3 });
    let state = ticTacToeModule.createInitialState();

    for (let turn = 0; turn < 9; turn += 1) {
      const move = runBot(bot, ticTacToeModule, state);
      expect(ticTacToeModule.isLegalMove(state, move)).toBe(true);
      state = ticTacToeModule.applyMove(state, move);
      if (ticTacToeModule.getResult(state) !== null) {
        break;
      }
    }
  });

  it('covers every legal move roughly uniformly over many seeds', () => {
    const state = ticTacToeModule.createInitialState();
    const counts = new Map<number, number>();

    for (let seed = 0; seed < 900; seed += 1) {
      const move = runBot(
        createRandomBot<TicTacToeState, TicTacToeMove>({ seed }),
        ticTacToeModule,
        state,
      );
      counts.set(move.cell, (counts.get(move.cell) ?? 0) + 1);
    }

    expect(counts.size).toBe(9);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(50);
    }
  });

  it('rejects an empty position', () => {
    const state = {
      ...ticTacToeModule.createInitialState(),
      board: [0, 0, 0, 1, 1, 1, 0, 1, 0] as const,
      currentPlayer: 0 as const,
    };

    expect(() =>
      createRandomBot<TicTacToeState, TicTacToeMove>().chooseMove({
        module: ticTacToeModule,
        state,
      }),
    ).toThrow(/legal moves/);
  });
});
