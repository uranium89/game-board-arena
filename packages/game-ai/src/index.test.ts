import { describe, expect, it } from 'vitest';
import { ticTacToeModule, type TicTacToeMove } from '@game-board-arena/game-engine';
import {
  BotAbortedError,
  BotError,
  IllegalBotMoveError,
  createSeededRandom,
  pickRandom,
  randomInteger,
  runBot,
  throwIfAborted,
  type Bot,
} from './index.js';

function firstLegalBot(): Bot<
  ReturnType<typeof ticTacToeModule.createInitialState>,
  TicTacToeMove
> {
  return {
    id: 'first-legal',
    name: 'First legal',
    chooseMove({ module, state }) {
      const move = module.getLegalMoves(state)[0];
      if (!move) {
        throw new Error('No moves');
      }
      return move;
    },
  };
}

describe('runBot harness', () => {
  it('returns a legal move from a bot', () => {
    const state = ticTacToeModule.createInitialState();
    const move = runBot(firstLegalBot(), ticTacToeModule, state);
    expect(move).toEqual({ cell: 0 });
  });

  it('fails the harness when a bot returns an illegal move', () => {
    const state = ticTacToeModule.createInitialState();
    const illegalBot: Bot<typeof state, TicTacToeMove> = {
      id: 'cheater',
      name: 'Cheater',
      chooseMove: () => ({ cell: 42 }),
    };

    expect(() => runBot(illegalBot, ticTacToeModule, state)).toThrow(IllegalBotMoveError);
  });

  it('fails when a bot is asked to move in a finished position', () => {
    const state = {
      ...ticTacToeModule.createInitialState(),
      board: [0, 0, 0, null, null, null, null, null, null] as const,
      currentPlayer: 1 as const,
    };

    expect(() => runBot(firstLegalBot(), ticTacToeModule, state)).toThrow(BotError);
  });

  it('rejects an aborted signal before and after the decision', () => {
    const state = ticTacToeModule.createInitialState();
    const controller = new AbortController();
    controller.abort();

    expect(() => throwIfAborted(controller.signal)).toThrow(BotAbortedError);
    expect(() =>
      runBot(firstLegalBot(), ticTacToeModule, state, { signal: controller.signal }),
    ).toThrow(BotAbortedError);
  });

  it('detects an abort raised while the bot is thinking', () => {
    const state = ticTacToeModule.createInitialState();
    const controller = new AbortController();
    const bot: Bot<typeof state, TicTacToeMove> = {
      id: 'aborter',
      name: 'Aborter',
      chooseMove: () => {
        controller.abort();
        return { cell: 4 };
      },
    };

    expect(() => runBot(bot, ticTacToeModule, state, { signal: controller.signal })).toThrow(
      BotAbortedError,
    );
  });
});

describe('seeded RNG', () => {
  it('is deterministic for the same seed', () => {
    const first = createSeededRandom('repeatable');
    const second = createSeededRandom('repeatable');
    const firstValues = Array.from({ length: 8 }, () => first());
    const secondValues = Array.from({ length: 8 }, () => second());

    expect(firstValues).toEqual(secondValues);
    expect(new Set(firstValues).size).toBeGreaterThan(1);
  });

  it('differs across seeds and stays in range', () => {
    const first = createSeededRandom(1);
    const second = createSeededRandom(2);
    const values = Array.from({ length: 32 }, () => first());

    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(first()).not.toBe(second());
  });

  it('picks the same move for the same seed', () => {
    const moves = ['a', 'b', 'c'] as const;
    expect(pickRandom(createSeededRandom(7), moves)).toBe(pickRandom(createSeededRandom(7), moves));
    expect(randomInteger(createSeededRandom(7), 3)).toBe(randomInteger(createSeededRandom(7), 3));
  });
});
