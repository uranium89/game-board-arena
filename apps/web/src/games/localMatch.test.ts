import { ticTacToeModule, type TicTacToeState } from '@game-board-arena/game-engine';
import { describe, expect, it } from 'vitest';
import { createLocalMatch, lastLocalMove, playLocalMove } from './localMatch.js';

function playSequence(
  match: ReturnType<typeof createLocalMatch>,
  moves: readonly { cell: number }[],
): ReturnType<typeof createLocalMatch> {
  let current = match;
  for (const move of moves) {
    const outcome = playLocalMove(ticTacToeModule, current, move);
    if (!outcome.accepted) {
      throw new Error(`Expected ${JSON.stringify(move)} to be accepted`);
    }
    current = outcome.match;
  }
  return current;
}

describe('localMatch', () => {
  it('creates a fresh match from a game module', () => {
    const match = createLocalMatch(ticTacToeModule);

    expect(match.moves).toEqual([]);
    expect(match.result).toBeNull();
    expect(match.state).toEqual(ticTacToeModule.createInitialState());
    expect(lastLocalMove(match)).toBeNull();
  });

  it('applies legal moves immutably and records history', () => {
    const match = createLocalMatch(ticTacToeModule);
    const outcome = playLocalMove(ticTacToeModule, match, { cell: 4 });

    expect(outcome.accepted).toBe(true);
    if (!outcome.accepted) {
      return;
    }
    expect(outcome.match.moves).toEqual([{ cell: 4 }]);
    expect(outcome.match.result).toBeNull();
    expect(lastLocalMove(outcome.match)).toEqual({ cell: 4 });

    expect(match.moves).toEqual([]);
    expect(ticTacToeModule.getLegalMoves(match.state as TicTacToeState)).toHaveLength(9);
  });

  it('rejects occupied cells without changing the match', () => {
    const match = playSequence(createLocalMatch(ticTacToeModule), [{ cell: 0 }]);
    const outcome = playLocalMove(ticTacToeModule, match, { cell: 0 });

    expect(outcome).toEqual({ accepted: false, reason: 'ILLEGAL_MOVE' });
    expect(match.moves).toHaveLength(1);
  });

  it('rejects moves after the match has ended', () => {
    const finished = playSequence(createLocalMatch(ticTacToeModule), [
      { cell: 0 },
      { cell: 3 },
      { cell: 1 },
      { cell: 4 },
      { cell: 2 },
    ]);

    expect(finished.result).toEqual({ kind: 'win', winner: 0 });
    expect(playLocalMove(ticTacToeModule, finished, { cell: 5 })).toEqual({
      accepted: false,
      reason: 'GAME_OVER',
    });
  });
});
