import { describe, expect, it } from 'vitest';
import {
  connectFourModule,
  ticTacToeModule,
  type ConnectFourMove,
  type ConnectFourState,
  type TicTacToeMove,
  type TicTacToeState,
} from '@game-board-arena/game-engine';
import {
  AI_DIFFICULTIES,
  AI_PROFILES,
  DEFAULT_AI_DIFFICULTY,
  createBotForDifficulty,
  isAiDifficulty,
  runBot,
} from './index.js';

describe('difficulty profiles', () => {
  it('exposes the shared Easy/Medium/Hard enum', () => {
    expect(AI_DIFFICULTIES).toEqual(['easy', 'medium', 'hard']);
    expect(DEFAULT_AI_DIFFICULTY).toBe('medium');
    expect(isAiDifficulty('easy')).toBe(true);
    expect(isAiDifficulty('impossible')).toBe(false);
    expect(Object.keys(AI_PROFILES)).toEqual(['easy', 'medium', 'hard']);
  });

  it('returns a legal move for every profile on both games', () => {
    for (const difficulty of AI_DIFFICULTIES) {
      const ticTacToeBot = createBotForDifficulty<TicTacToeState, TicTacToeMove>(difficulty, {
        timeBudgetMs: 50,
      });
      const connectFourBot = createBotForDifficulty<ConnectFourState, ConnectFourMove>(difficulty, {
        timeBudgetMs: 50,
      });
      const ticTacToeState = ticTacToeModule.createInitialState();
      const connectFourState = connectFourModule.createInitialState();

      expect(
        ticTacToeModule.isLegalMove(
          ticTacToeState,
          runBot(ticTacToeBot, ticTacToeModule, ticTacToeState),
        ),
      ).toBe(true);
      expect(
        connectFourModule.isLegalMove(
          connectFourState,
          runBot(connectFourBot, connectFourModule, connectFourState),
        ),
      ).toBe(true);
    }
  });

  it('Easy takes an immediate Tic-Tac-Toe win', () => {
    const state: TicTacToeState = {
      board: [0, 0, null, null, 1, null, null, null, null],
      currentPlayer: 0,
    };
    const bot = createBotForDifficulty<TicTacToeState, TicTacToeMove>('easy');

    expect(runBot(bot, ticTacToeModule, state)).toEqual({ cell: 2 });
  });

  it('Easy blocks an immediate Tic-Tac-Toe threat', () => {
    const state: TicTacToeState = {
      board: [1, 1, null, null, 0, null, null, null, null],
      currentPlayer: 0,
    };
    const bot = createBotForDifficulty<TicTacToeState, TicTacToeMove>('easy');

    expect(runBot(bot, ticTacToeModule, state)).toEqual({ cell: 2 });
  });

  it('Easy blocks an immediate Connect Four threat', () => {
    const state: ConnectFourState = {
      board: [...Array<null>(35).fill(null), 0, 1, 1, 1, null, null, null],
      currentPlayer: 0,
    };
    const bot = createBotForDifficulty<ConnectFourState, ConnectFourMove>('easy');

    expect(runBot(bot, connectFourModule, state)).toEqual({ column: 4 });
  });

  it('Medium is deterministic for a fixed seed and position', () => {
    const bot = createBotForDifficulty<TicTacToeState, TicTacToeMove>('medium', {
      seed: 12,
      timeBudgetMs: 100,
    });
    const state = ticTacToeModule.createInitialState();

    expect(runBot(bot, ticTacToeModule, state)).toEqual(runBot(bot, ticTacToeModule, state));
  });

  it('applies profile overrides', () => {
    const bot = createBotForDifficulty<TicTacToeState, TicTacToeMove>('hard', {
      maxDepth: 1,
      timeBudgetMs: 10,
      randomMoveChance: 0,
    });

    expect(bot.id).toBe('hard');
    expect(runBot(bot, ticTacToeModule, ticTacToeModule.createInitialState())).toBeDefined();
  });
});
