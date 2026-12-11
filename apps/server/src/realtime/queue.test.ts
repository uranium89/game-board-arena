import { describe, expect, it } from 'vitest';
import { QuickMatchQueue, QueueError } from './queue.js';

const A = { playerId: 'a', displayName: 'Alice' };
const B = { playerId: 'b', displayName: 'Bob' };
const C = { playerId: 'c', displayName: 'Cara' };

function createQueue(now: () => number = () => 1_000) {
  return new QuickMatchQueue({ now, fallbackMs: 30_000 });
}

describe('QuickMatchQueue', () => {
  it('queues one player and reports their FIFO position', () => {
    const queue = createQueue();
    const result = queue.join({ ...A, gameId: 'tic-tac-toe' });

    expect(result.type).toBe('queued');
    if (result.type === 'queued') {
      expect(result.position).toBe(1);
      expect(result.entry.fallbackAt).toBe(31_000);
    }
    expect(queue.position(A.playerId)).toBe(1);
    expect(queue.size).toBe(1);
  });

  it('pairs the two oldest players in the same game and removes both exactly once', () => {
    const queue = createQueue();
    queue.join({ ...A, gameId: 'tic-tac-toe' });
    const matched = queue.join({ ...B, gameId: 'tic-tac-toe' });

    expect(matched.type).toBe('matched');
    if (matched.type === 'matched') {
      expect(matched.players.map((entry) => entry.playerId)).toEqual(['a', 'b']);
    }
    expect(queue.size).toBe(0);
    expect(queue.position(A.playerId)).toBeNull();

    const third = queue.join({ ...C, gameId: 'tic-tac-toe' });
    expect(third.type).toBe('queued');
    expect(queue.size).toBe(1);
  });

  it('never pairs a cancelled player', () => {
    const queue = createQueue();
    queue.join({ ...A, gameId: 'tic-tac-toe' });
    expect(queue.cancel(A.playerId)?.playerId).toBe('a');
    queue.join({ ...B, gameId: 'tic-tac-toe' });

    const next = queue.join({ ...C, gameId: 'tic-tac-toe' });
    expect(next.type).toBe('matched');
    if (next.type === 'matched') {
      expect(next.players.map((entry) => entry.playerId)).toEqual(['b', 'c']);
      expect(next.players.some((entry) => entry.playerId === 'a')).toBe(false);
    }
  });

  it('handles the simultaneous join/cancel race deterministically', () => {
    const queue = createQueue();
    queue.join({ ...A, gameId: 'tic-tac-toe' });
    const matched = queue.join({ ...B, gameId: 'tic-tac-toe' });
    expect(matched.type).toBe('matched');

    // A late cancel after pairing cannot corrupt an already-paired room.
    expect(queue.cancel(A.playerId)).toBeNull();
    expect(queue.size).toBe(0);

    // Reverse order: cancel first leaves the remaining player queued once.
    const other = createQueue();
    other.join({ ...A, gameId: 'tic-tac-toe' });
    other.cancel(A.playerId);
    const joined = other.join({ ...B, gameId: 'tic-tac-toe' });
    expect(joined.type).toBe('queued');
    expect(other.size).toBe(1);
  });

  it('does not pair players across different games', () => {
    const queue = createQueue();
    queue.join({ ...A, gameId: 'tic-tac-toe' });
    const otherGame = queue.join({ ...B, gameId: 'connect-four' });

    expect(otherGame.type).toBe('queued');
    expect(queue.size).toBe(2);
  });

  it('rejects duplicate queue joins and unknown cancels', () => {
    const queue = createQueue();
    queue.join({ ...A, gameId: 'tic-tac-toe' });
    expect(() => queue.join({ ...A, gameId: 'connect-four' })).toThrowError(
      expect.objectContaining({ code: 'QUEUE_ALREADY_JOINED' }),
    );
    expect(queue.cancel('missing')).toBeNull();
    expect(new QueueError('QUEUE_NOT_JOINED', 'not queued').code).toBe('QUEUE_NOT_JOINED');
  });

  it('expires waiting players after the AI fallback deadline', () => {
    let now = 1_000;
    const queue = createQueue(() => now);
    queue.join({ ...A, gameId: 'tic-tac-toe' });
    queue.join({ ...B, gameId: 'connect-four' });

    now += 30_001;
    const expired = queue.checkFallback();
    expect(expired.map((entry) => entry.playerId).sort()).toEqual(['a', 'b']);
    expect(queue.size).toBe(0);
    expect(queue.position(A.playerId)).toBeNull();
  });

  it('clears all queues', () => {
    const queue = createQueue();
    queue.join({ ...A, gameId: 'tic-tac-toe' });
    queue.clear();
    expect(queue.size).toBe(0);
  });
});
