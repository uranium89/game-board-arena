import { describe, expect, it } from 'vitest';
import { ticTacToeModule, type TicTacToeMove } from '@game-board-arena/game-engine';
import { handleBotRequest } from './botWorkerCore.js';

describe('handleBotRequest', () => {
  it('returns a legal move for a registered game', () => {
    const response = handleBotRequest({
      type: 'move',
      requestId: 1,
      gameId: 'tic-tac-toe',
      state: ticTacToeModule.serialize(ticTacToeModule.createInitialState()),
      difficulty: 'easy',
      seed: 4,
    });

    expect(response.type).toBe('move');
    if (response.type === 'move') {
      expect(
        ticTacToeModule.isLegalMove(
          ticTacToeModule.createInitialState(),
          response.move as TicTacToeMove,
        ),
      ).toBe(true);
    }
  });

  it('returns a structured error for an unknown game', () => {
    const response = handleBotRequest({
      type: 'move',
      requestId: 2,
      gameId: 'unknown-game',
      state: null,
      difficulty: 'easy',
    });

    expect(response).toMatchObject({
      type: 'error',
      requestId: 2,
      name: 'UnknownGameError',
    });
  });

  it('returns a structured error for an invalid state', () => {
    const response = handleBotRequest({
      type: 'move',
      requestId: 3,
      gameId: 'tic-tac-toe',
      state: { board: [] },
      difficulty: 'easy',
    });

    expect(response.type).toBe('error');
  });
});
