import { describe, expect, it } from 'vitest';
import { InMemoryRoomManager, RoomError, generateRoomCode, toRoomSummary } from './rooms.js';

const HOST = { playerId: 'host-1', displayName: 'Host One' };
const GUEST = { playerId: 'guest-1', displayName: 'Guest One' };

function createManager(now: () => number = () => 1_000) {
  let codeIndex = 0;
  return new InMemoryRoomManager({
    now,
    codeGenerator: () => `ABC${String(codeIndex++).padStart(3, '0')}`,
    matchIdGenerator: () => 'match-1',
    waitingTtlMs: 1_000,
    finishedTtlMs: 500,
  });
}

describe('InMemoryRoomManager', () => {
  it('creates a six-character room with the host in seat 0', () => {
    const manager = createManager();
    const room = manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });

    expect(room.code).toMatch(/^[A-Z0-9]{6}$/);
    expect(room.hostId).toBe(HOST.playerId);
    expect(room.players).toHaveLength(1);
    expect(room.players[0]?.seat).toBe(0);
    expect(room.status).toBe('waiting');
    expect(manager.findRoomForPlayer(HOST.playerId)?.code).toBe(room.code);

    const summary = toRoomSummary(room);
    expect(summary.players).toHaveLength(1);
    expect(summary.maxPlayers).toBe(2);
  });

  it('generates codes without ambiguous characters', () => {
    for (let index = 0; index < 50; index += 1) {
      expect(generateRoomCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    }
  });

  it('joins a guest into seat 1 and rejects a third player', () => {
    const manager = createManager();
    const room = manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });

    const joined = manager.joinRoom(room.code, GUEST);
    expect(joined.players).toHaveLength(2);
    expect(joined.players[1]?.seat).toBe(1);
    expect(joined.status).toBe('waiting');

    expect(() =>
      manager.joinRoom(room.code, { playerId: 'third', displayName: 'Third' }),
    ).toThrowError(expect.objectContaining({ code: 'ROOM_FULL' }));
  });

  it('treats a double join as idempotent and never duplicates a seat', () => {
    const manager = createManager();
    const room = manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });
    manager.joinRoom(room.code, GUEST);
    const again = manager.joinRoom(room.code, GUEST);

    expect(again.players).toHaveLength(2);
    expect(new Set(again.players.map((player) => player.playerId)).size).toBe(2);
  });

  it('rejects unknown rooms and players outside a room', () => {
    const manager = createManager();

    expect(() => manager.joinRoom('ZZZZZZ', GUEST)).toThrowError(
      expect.objectContaining({ code: 'ROOM_NOT_FOUND' }),
    );
    expect(() => manager.leaveRoom('ZZZZZZ', GUEST.playerId)).toThrowError(
      expect.objectContaining({ code: 'ROOM_NOT_FOUND' }),
    );

    const room = manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });
    expect(() => manager.leaveRoom(room.code, 'stranger')).toThrowError(
      expect.objectContaining({ code: 'NOT_IN_ROOM' }),
    );
    expect(() => manager.setReady(room.code, 'stranger', true)).toThrowError(
      expect.objectContaining({ code: 'NOT_IN_ROOM' }),
    );
  });

  it('transfers host when the host leaves and destroys an empty room', () => {
    const manager = createManager();
    const room = manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });
    manager.joinRoom(room.code, GUEST);

    const hostLeft = manager.leaveRoom(room.code, HOST.playerId);
    expect(hostLeft.destroyed).toBe(false);
    expect(hostLeft.room?.hostId).toBe(GUEST.playerId);
    expect(hostLeft.room?.players).toHaveLength(1);

    const guestLeft = manager.leaveRoom(room.code, GUEST.playerId);
    expect(guestLeft.destroyed).toBe(true);
    expect(guestLeft.room).toBeNull();
    expect(manager.getRoom(room.code)).toBeNull();
  });

  it('enforces host-only start and both-ready rules', () => {
    const manager = createManager();
    const room = manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });

    expect(() => manager.startMatch(room.code, HOST.playerId)).toThrowError(
      expect.objectContaining({ code: 'NOT_READY' }),
    );

    manager.joinRoom(room.code, GUEST);
    expect(() => manager.startMatch(room.code, GUEST.playerId)).toThrowError(
      expect.objectContaining({ code: 'NOT_HOST' }),
    );

    manager.setReady(room.code, HOST.playerId, true);
    expect(manager.getRoom(room.code)?.status).toBe('waiting');
    const ready = manager.setReady(room.code, GUEST.playerId, true);
    expect(ready.status).toBe('ready');

    const started = manager.startMatch(room.code, HOST.playerId);
    expect(started.matchId).toBe('match-1');
    expect(manager.getRoom(room.code)?.status).toBe('playing');
  });

  it('hides private and full rooms from the public list', () => {
    const manager = createManager();
    manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });
    const privateRoom = manager.createRoom({
      host: { playerId: 'host-2', displayName: 'Host Two' },
      gameId: 'connect-four',
      visibility: 'private',
    });
    const full = manager.createRoom({
      host: { playerId: 'host-3', displayName: 'Host Three' },
      gameId: 'connect-four',
    });
    manager.joinRoom(full.code, { playerId: 'guest-3', displayName: 'Guest Three' });

    const publicRooms = manager.listPublic();
    expect(publicRooms.map((room) => room.code)).not.toContain(privateRoom.code);
    expect(publicRooms.map((room) => room.code)).not.toContain(full.code);
    expect(manager.listPublic('connect-four')).toHaveLength(0);
    expect(manager.listPublic('tic-tac-toe')).toHaveLength(1);
  });

  it('garbage collects inactive waiting and finished rooms', () => {
    let now = 1_000;
    const manager = createManager(() => now);
    const waiting = manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });

    now += 1_001;
    expect(manager.gc()).toContain(waiting.code);
    expect(manager.getRoom(waiting.code)).toBeNull();

    const finished = manager.createRoom({
      host: { playerId: 'host-2', displayName: 'Host Two' },
      gameId: 'tic-tac-toe',
    });
    manager.joinRoom(finished.code, { playerId: 'guest-2', displayName: 'Guest Two' });
    manager.setReady(finished.code, 'host-2', true);
    manager.setReady(finished.code, 'guest-2', true);
    manager.startMatch(finished.code, 'host-2');
    manager.markMatchFinished(finished.code, 'match-1');
    now += 501;
    expect(manager.gc()).toContain(finished.code);

    const active = manager.createRoom({
      host: { playerId: 'host-3', displayName: 'Host Three' },
      gameId: 'tic-tac-toe',
    });
    now += 500;
    expect(manager.gc()).not.toContain(active.code);
  });

  it('prevents one player from holding multiple rooms', () => {
    const manager = createManager();
    manager.createRoom({ host: HOST, gameId: 'tic-tac-toe' });
    expect(() => manager.createRoom({ host: HOST, gameId: 'connect-four' })).toThrowError(
      expect.objectContaining({ code: 'ALREADY_IN_ROOM' }),
    );
  });

  it('exposes room errors with protocol codes', () => {
    const error = new RoomError('ROOM_NOT_FOUND', 'missing');
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('ROOM_NOT_FOUND');
  });
});
