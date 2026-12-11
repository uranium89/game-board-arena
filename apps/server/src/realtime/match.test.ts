import { describe, expect, it } from 'vitest';
import {
  builtInGameModules,
  registerBuiltInGames,
  type GameModule,
} from '@game-board-arena/game-engine';
import { MatchCreationError, MatchRunner, type OnlineMatch } from './match.js';

registerBuiltInGames();

const PLAYERS = [
  { playerId: 'player-0', displayName: 'Player Zero', seat: 0 as const },
  { playerId: 'player-1', displayName: 'Player One', seat: 1 as const },
];

function createRunner(now: () => number = () => 1_000): MatchRunner {
  return new MatchRunner({ now });
}

function createMatch(
  runner: MatchRunner,
  gameId = 'tic-tac-toe',
  options: { timeControl?: { mode: 'per-move' | 'total'; seconds: number } | null } = {},
): OnlineMatch {
  return runner.createMatch({
    id: `match-${gameId}`,
    code: 'ABC123',
    gameId,
    players: PLAYERS,
    timeControl: options.timeControl ?? null,
    now: 1_000,
  });
}

function stateSignature(match: OnlineMatch): string {
  return JSON.stringify(match.module.serialize(match.state));
}

describe('MatchRunner', () => {
  it.each(builtInGameModules.map((module) => [module.id, module]))(
    'runs a complete %s match with monotonic ply',
    (_id, module: GameModule<unknown, unknown>) => {
      const runner = createRunner();
      const match = runner.createMatch({
        id: 'complete',
        code: 'ABC123',
        gameId: module.id,
        players: PLAYERS,
        now: 1_000,
      });

      let moves = 0;
      while (match.result === null && moves < 500) {
        const legal = module.getLegalMoves(match.state);
        expect(legal.length).toBeGreaterThan(0);
        const seat = module.getCurrentPlayer(match.state);
        const player = match.seats.find((candidate) => candidate.seat === seat);
        expect(player).toBeDefined();
        const before = match.ply;
        const outcome = runner.applyMove(match, player?.playerId ?? '', legal[0]);
        expect(outcome.accepted).toBe(true);
        if (outcome.accepted) {
          expect(outcome.match.ply).toBe(before + 1);
          expect(outcome.match.ply).toBe(moves + 1);
        }
        moves += 1;
      }

      expect(match.result).not.toBeNull();
      expect(runner.snapshot(match).ply).toBe(match.ply);
      expect(match.moves).toHaveLength(match.ply);
    },
  );

  it('rejects out-of-turn, outsider, malformed, stale, and illegal moves without changing state', () => {
    const runner = createRunner();
    const match = createMatch(runner);

    const before = stateSignature(match);
    expect(runner.applyMove(match, 'player-1', { cell: 0 })).toMatchObject({
      accepted: false,
      reason: 'NOT_YOUR_TURN',
    });
    expect(runner.applyMove(match, 'stranger', { cell: 0 })).toMatchObject({
      accepted: false,
      reason: 'NOT_A_PLAYER',
    });
    expect(runner.applyMove(match, 'player-0', null)).toMatchObject({
      accepted: false,
      reason: 'MALFORMED_MOVE',
    });
    expect(runner.applyMove(match, 'player-0', { cell: 99 })).toMatchObject({
      accepted: false,
      reason: 'ILLEGAL_MOVE',
    });
    expect(runner.applyMove(match, 'player-0', { cell: 0 }, 4)).toMatchObject({
      accepted: false,
      reason: 'STALE_MOVE',
    });
    expect(stateSignature(match)).toBe(before);
    expect(match.ply).toBe(0);

    const accepted = runner.applyMove(match, 'player-0', { cell: 0 });
    expect(accepted.accepted).toBe(true);
    expect(match.ply).toBe(1);

    expect(runner.applyMove(match, 'player-0', { cell: 0 }, 0)).toMatchObject({
      accepted: false,
      reason: 'STALE_MOVE',
    });
    expect(runner.applyMove(match, 'player-0', { cell: 1 })).toMatchObject({
      accepted: false,
      reason: 'NOT_YOUR_TURN',
    });
    expect(match.ply).toBe(1);
  });

  it('does not mutate the previous state when a move is rejected', () => {
    const runner = createRunner();
    const match = createMatch(runner);
    const before = stateSignature(match);
    runner.applyMove(match, 'player-1', { cell: 0 });
    expect(stateSignature(match)).toBe(before);
  });

  it('ends a match on resign with the opponent as winner', () => {
    const runner = createRunner();
    const match = createMatch(runner);
    const ended = runner.resign(match, 'player-1');

    expect(ended?.result).toEqual({ kind: 'win', winner: 0 });
    expect(ended?.endReason).toBe('resign');
    expect(runner.resign(match, 'player-0')).toBeNull();
    expect(runner.snapshot(match).endReason).toBe('resign');
  });

  it('supports draw offers, expiry, and acceptance', () => {
    let now = 1_000;
    const runner = createRunner(() => now);
    const match = createMatch(runner);

    expect(runner.offerDraw(match, 'player-0', 30_000)).toBe(true);
    expect(runner.respondDraw(match, 'player-0', true)).toBe(false);
    now += 30_001;
    expect(runner.respondDraw(match, 'player-1', true)).toBe(false);
    expect(match.drawOffer).toBeNull();

    runner.offerDraw(match, 'player-0', 30_000);
    expect(runner.respondDraw(match, 'player-1', true)).toBe(true);
    expect(match.result).toEqual({ kind: 'draw' });
    expect(match.endReason).toBe('draw');
  });

  it('ends a match when the active player times out on a per-move clock', () => {
    const runner = createRunner(() => 1_000);
    const match = createMatch(runner, 'tic-tac-toe', {
      timeControl: { mode: 'per-move', seconds: 5 },
    });

    expect(match.turnDeadline).toBe(6_000);
    expect(runner.checkTimeout(match, 5_999)).toBe(false);
    expect(runner.checkTimeout(match, 6_000)).toBe(true);
    expect(match.result).toEqual({ kind: 'win', winner: 1 });
    expect(match.endReason).toBe('timeout');
    expect(runner.clocks(match)).toBeNull(); // no clock after the match ends
  });

  it('tracks remaining time for a total clock and advances the deadline', () => {
    let now = 1_000;
    const runner = createRunner(() => now);
    const match = createMatch(runner, 'tic-tac-toe', {
      timeControl: { mode: 'total', seconds: 10 },
    });

    now = 3_000;
    const outcome = runner.applyMove(match, 'player-0', { cell: 0 });
    expect(outcome.accepted).toBe(true);
    expect(match.remainingMs[0]).toBe(8_000);
    expect(match.turnDeadline).toBe(13_000);
    const clocks = runner.clocks(match, 4_000);
    expect(clocks).not.toBeNull();
    expect(clocks?.remainingMs[0]).toBe(8_000);
    expect(clocks?.remainingMs[1]).toBe(9_000);
  });

  it('rejects unknown games at creation', () => {
    const runner = createRunner();
    expect(() =>
      runner.createMatch({
        id: 'bad',
        code: 'ABC123',
        gameId: 'does-not-exist',
        players: PLAYERS,
      }),
    ).toThrow(MatchCreationError);
  });
});
