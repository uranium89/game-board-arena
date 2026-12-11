import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ClientMessage, ServerMessage } from '@game-board-arena/protocol';
import type { OnlineTransport } from './transport.js';
import { useOnlineSession } from './useOnlineSession.js';

function createFakeTransport() {
  const sent: ClientMessage[] = [];
  const messageListeners = new Set<(message: ServerMessage) => void>();
  const openListeners = new Set<() => void>();
  const closeListeners = new Set<() => void>();
  let status: OnlineTransport['status'] = 'connecting';

  const transport: OnlineTransport = {
    get status() {
      return status;
    },
    send(message) {
      sent.push(message);
    },
    close() {
      status = 'closed';
    },
    onMessage(listener) {
      messageListeners.add(listener);
      return () => messageListeners.delete(listener);
    },
    onOpen(listener) {
      openListeners.add(listener);
      return () => openListeners.delete(listener);
    },
    onClose(listener) {
      closeListeners.add(listener);
      return () => closeListeners.delete(listener);
    },
  };

  return {
    transport,
    sent,
    open() {
      status = 'open';
      for (const listener of openListeners) {
        listener();
      }
    },
    emit(message: ServerMessage) {
      for (const listener of messageListeners) {
        listener(message);
      }
    },
    closeFromServer() {
      status = 'closed';
      for (const listener of closeListeners) {
        listener();
      }
    },
  };
}

const WELCOME: ServerMessage = {
  v: 1,
  type: 'welcome',
  playerId: 'player-1',
  displayName: 'Guest Falcon',
  token: 'token-1',
  reconnect: false,
};

const ROOM: ServerMessage = {
  v: 1,
  type: 'room',
  room: {
    code: 'ABC123',
    gameId: 'tic-tac-toe',
    visibility: 'public',
    status: 'waiting',
    hostId: 'player-1',
    players: [
      {
        playerId: 'player-1',
        displayName: 'Guest Falcon',
        seat: 0,
        ready: false,
        connected: true,
      },
    ],
    maxPlayers: 2,
    spectators: [],
    timeControl: null,
    allowSpectators: true,
    matchId: null,
    createdAt: 1,
    updatedAt: 1,
  },
  you: { playerId: 'player-1', seat: 0 },
};

const MATCH_SNAPSHOT: Extract<ServerMessage, { type: 'matchStart' }>['match'] = {
  code: 'ABC123',
  matchId: 'match-1',
  gameId: 'tic-tac-toe',
  state: { board: Array(9).fill(null), currentPlayer: 0 },
  ply: 0,
  currentPlayer: 0,
  seats: [
    { playerId: 'player-1', displayName: 'Guest Falcon', seat: 0 },
    { playerId: 'player-2', displayName: 'Guest Heron', seat: 1 },
  ],
  result: null,
  endReason: null,
  clocks: null,
  startedAt: 1,
};

const MATCH: ServerMessage = {
  v: 1,
  type: 'matchStart',
  match: MATCH_SNAPSHOT,
};

describe('useOnlineSession', () => {
  it('reduces welcome, room, match, rejection, and queue messages', () => {
    const fake = createFakeTransport();
    const { result } = renderHook(() =>
      useOnlineSession({
        gameId: 'tic-tac-toe',
        transportFactory: () => fake.transport,
      }),
    );

    act(() => fake.open());
    expect(fake.sent[0]).toMatchObject({ type: 'listRooms', gameId: 'tic-tac-toe' });
    expect(result.current.status).toBe('open');

    act(() => fake.emit(WELCOME));
    expect(result.current.identity).toEqual({
      playerId: 'player-1',
      displayName: 'Guest Falcon',
    });

    act(() =>
      fake.emit({
        v: 1,
        type: 'roomList',
        rooms: [],
      }),
    );
    expect(result.current.roomsLoaded).toBe(true);

    act(() => fake.emit(ROOM));
    expect(result.current.room?.code).toBe('ABC123');
    expect(result.current.seat).toBe(0);

    act(() => result.current.createRoom('private'));
    expect(fake.sent.at(-1)).toMatchObject({
      type: 'createRoom',
      gameId: 'tic-tac-toe',
      visibility: 'private',
    });

    act(() => fake.emit(MATCH));
    expect(result.current.match?.matchId).toBe('match-1');

    act(() => result.current.move({ cell: 0 }));
    expect(result.current.pendingPly).toBe(0);
    expect(fake.sent.at(-1)).toMatchObject({
      type: 'move',
      code: 'ABC123',
      expectedPly: 0,
    });

    act(() =>
      fake.emit({
        v: 1,
        type: 'moveRejected',
        code: 'ABC123',
        matchId: 'match-1',
        reason: 'ILLEGAL_MOVE',
        ply: 0,
      }),
    );
    expect(result.current.rejection).toBe('ILLEGAL_MOVE');
    expect(result.current.pendingPly).toBeNull();

    act(() =>
      fake.emit({
        v: 1,
        type: 'stateUpdate',
        match: { ...MATCH_SNAPSHOT, ply: 1, currentPlayer: 1 },
        lastMove: { cell: 0 },
      }),
    );
    expect(result.current.match?.ply).toBe(1);
    expect(result.current.lastMove).toEqual({ cell: 0 });

    act(() =>
      fake.emit({
        v: 1,
        type: 'queueJoined',
        gameId: 'tic-tac-toe',
        position: 2,
        fallbackAt: 2_000,
      }),
    );
    expect(result.current.queue?.position).toBe(2);

    act(() =>
      fake.emit({
        v: 1,
        type: 'queueFallback',
        gameId: 'tic-tac-toe',
      }),
    );
    expect(result.current.queue).toBeNull();
    expect(result.current.queueFallback).toBe(true);

    act(() => fake.closeFromServer());
    expect(result.current.status).toBe('closed');
  });
});
