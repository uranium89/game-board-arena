import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { ServerMessage } from '@game-board-arena/protocol';
import { getGame } from '@game-board-arena/game-engine';
import { buildServer, parseEnv } from '../index.js';
import { ConnectionRegistry } from './registry.js';

interface TestClient {
  readonly socket: WebSocket;
  open(): Promise<void>;
  next(): Promise<ServerMessage>;
  close(): Promise<void>;
}

function createClient(url: string): TestClient {
  const socket = new WebSocket(url);
  const messages: ServerMessage[] = [];
  const waiters: Array<(message: ServerMessage) => void> = [];

  socket.on('message', (data) => {
    const message = JSON.parse(data.toString()) as ServerMessage;
    const waiter = waiters.shift();
    if (waiter) {
      waiter(message);
    } else {
      messages.push(message);
    }
  });

  return {
    socket,
    open: () =>
      new Promise<void>((resolve, reject) => {
        if (socket.readyState === WebSocket.OPEN) {
          resolve();
          return;
        }
        socket.once('open', () => resolve());
        socket.once('error', reject);
      }),
    next: () =>
      new Promise<ServerMessage>((resolve) => {
        const queued = messages.shift();
        if (queued) {
          resolve(queued);
        } else {
          waiters.push(resolve);
        }
      }),
    close: () =>
      new Promise<void>((resolve) => {
        if (socket.readyState === WebSocket.CLOSED) {
          resolve();
          return;
        }
        socket.once('close', () => resolve());
        if (socket.readyState === WebSocket.CONNECTING) {
          socket.terminate();
        } else {
          socket.close();
        }
      }),
  };
}

async function nextOfType<T extends ServerMessage['type']>(
  client: TestClient,
  type: T,
): Promise<Extract<ServerMessage, { type: T }>> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const message = await client.next();
    if (message.type === type) {
      return message as Extract<ServerMessage, { type: T }>;
    }
  }
  throw new Error(`Did not receive a ${type} message`);
}

async function startServer() {
  const registry = new ConnectionRegistry();
  const app = buildServer({
    config: parseEnv({
      LOG_LEVEL: 'silent',
      GUEST_TOKEN_SECRET: 'test-guest-secret-at-least-16',
      WS_HEARTBEAT_MS: '60000',
    }),
    realtime: { registry },
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Expected an ephemeral TCP port');
  }
  return {
    app,
    registry,
    url: `ws://127.0.0.1:${(address as AddressInfo).port}/ws`,
  };
}

describe('WebSocket gateway and guest sessions', () => {
  it('issues a welcome with a stable playerId to two clients', async () => {
    const { app, url } = await startServer();
    const first = createClient(url);
    const second = createClient(url);

    try {
      await first.open();
      const firstWelcome = await first.next();
      await second.open();
      const secondWelcome = await second.next();

      expect(firstWelcome.type).toBe('welcome');
      expect(secondWelcome.type).toBe('welcome');
      if (firstWelcome.type === 'welcome' && secondWelcome.type === 'welcome') {
        expect(firstWelcome.playerId).not.toBe(secondWelcome.playerId);
        expect(firstWelcome.token).not.toBe(secondWelcome.token);
        expect(firstWelcome.reconnect).toBe(false);
        expect(firstWelcome.displayName.length).toBeGreaterThan(0);
      }
    } finally {
      await first.close();
      await second.close();
      await app.close();
    }
  });

  it('restores the same identity when a client reconnects with its token', async () => {
    const { app, url } = await startServer();
    const first = createClient(url);

    try {
      await first.open();
      const welcome = await first.next();
      expect(welcome.type).toBe('welcome');
      if (welcome.type !== 'welcome') {
        return;
      }
      await first.close();

      const resumed = createClient(`${url}?token=${encodeURIComponent(welcome.token)}`);
      await resumed.open();
      const resumedWelcome = await resumed.next();
      expect(resumedWelcome.type).toBe('welcome');
      if (resumedWelcome.type === 'welcome') {
        expect(resumedWelcome.playerId).toBe(welcome.playerId);
        expect(resumedWelcome.displayName).toBe(welcome.displayName);
        expect(resumedWelcome.reconnect).toBe(true);
      }
      await resumed.close();
    } finally {
      await app.close();
    }
  });

  it('returns typed errors for invalid messages and closes repeated abusers', async () => {
    const { app, url } = await startServer();
    const client = createClient(url);

    try {
      await client.open();
      await client.next();

      client.socket.send('{not json');
      const firstError = await client.next();
      expect(firstError.type).toBe('error');
      if (firstError.type === 'error') {
        expect(firstError.code).toBe('INVALID_MESSAGE');
      }

      const closed = new Promise<number>((resolve) => {
        client.socket.once('close', (code) => resolve(code));
      });
      for (let index = 0; index < 5; index += 1) {
        client.socket.send('{not json');
      }
      await expect(closed).resolves.toBe(1008);
    } finally {
      await client.close();
      await app.close();
    }
  });

  it('creates, joins, readies, starts, and finishes a room over the gateway', async () => {
    const { app, url } = await startServer();
    const host = createClient(url);
    const guest = createClient(url);

    try {
      await host.open();
      await host.next();
      await guest.open();
      await guest.next();

      host.socket.send(JSON.stringify({ v: 1, type: 'createRoom', gameId: 'tic-tac-toe' }));
      const created = await nextOfType(host, 'room');
      expect(created.room.players).toHaveLength(1);
      expect(created.you.seat).toBe(0);

      guest.socket.send(JSON.stringify({ v: 1, type: 'joinRoom', code: created.room.code }));
      const joined = await nextOfType(guest, 'room');
      expect(joined.room.players).toHaveLength(2);
      expect(joined.you.seat).toBe(1);
      await nextOfType(host, 'room');

      host.socket.send(
        JSON.stringify({ v: 1, type: 'setReady', code: created.room.code, ready: true }),
      );
      await nextOfType(host, 'room');
      guest.socket.send(
        JSON.stringify({ v: 1, type: 'setReady', code: created.room.code, ready: true }),
      );
      const ready = await nextOfType(host, 'room');
      expect(ready.room.status).toBe('ready');

      host.socket.send(JSON.stringify({ v: 1, type: 'startMatch', code: created.room.code }));
      const playing = await nextOfType(host, 'room');
      expect(playing.room.status).toBe('playing');
      expect(playing.room.matchId).not.toBeNull();
    } finally {
      await host.close();
      await guest.close();
      await app.close();
    }
  });

  it('rejects an out-of-turn move and completes an authoritative tic-tac-toe match', async () => {
    const { app, url } = await startServer();
    const host = createClient(url);
    const guest = createClient(url);

    try {
      await host.open();
      const hostWelcome = await host.next();
      await guest.open();
      const guestWelcome = await guest.next();
      if (hostWelcome.type !== 'welcome' || guestWelcome.type !== 'welcome') {
        throw new Error('Expected welcome messages');
      }

      host.socket.send(JSON.stringify({ v: 1, type: 'createRoom', gameId: 'tic-tac-toe' }));
      const created = await nextOfType(host, 'room');
      guest.socket.send(JSON.stringify({ v: 1, type: 'joinRoom', code: created.room.code }));
      await nextOfType(guest, 'room');
      host.socket.send(
        JSON.stringify({ v: 1, type: 'setReady', code: created.room.code, ready: true }),
      );
      await nextOfType(host, 'room');
      guest.socket.send(
        JSON.stringify({ v: 1, type: 'setReady', code: created.room.code, ready: true }),
      );
      await nextOfType(host, 'room');
      host.socket.send(JSON.stringify({ v: 1, type: 'startMatch', code: created.room.code }));

      const start = await nextOfType(host, 'matchStart');
      const game = getGame('tic-tac-toe');
      let snapshot = start.match;

      // The guest is seated second, so a guest move is out of turn.
      guest.socket.send(
        JSON.stringify({
          v: 1,
          type: 'move',
          code: created.room.code,
          move: { cell: 4 },
          expectedPly: 0,
        }),
      );
      const rejected = await nextOfType(guest, 'moveRejected');
      expect(rejected.reason).toBe('NOT_YOUR_TURN');
      expect(rejected.ply).toBe(0);

      while (snapshot.result === null) {
        const legal = game.getLegalMoves(snapshot.state);
        expect(legal.length).toBeGreaterThan(0);
        const seat = snapshot.seats.find((candidate) => candidate.seat === snapshot.currentPlayer);
        if (!seat) {
          throw new Error('Missing active seat');
        }
        const client = seat.playerId === hostWelcome.playerId ? host : guest;
        client.socket.send(
          JSON.stringify({
            v: 1,
            type: 'move',
            code: created.room.code,
            move: legal[0],
            expectedPly: snapshot.ply,
          }),
        );
        const update = await nextOfType(host, 'stateUpdate');
        snapshot = update.match;
        expect(snapshot.ply).toBeGreaterThan(0);
      }

      expect(snapshot.result).not.toBeNull();
      const end = await nextOfType(host, 'matchEnd');
      expect(end.match.ply).toBe(snapshot.ply);
      expect(end.match.result).toEqual(snapshot.result);
    } finally {
      await host.close();
      await guest.close();
      await app.close();
    }
  });

  it('pairs two quick-match players into a private started room', async () => {
    const { app, url } = await startServer();
    const host = createClient(url);
    const guest = createClient(url);

    try {
      await host.open();
      await host.next();
      await guest.open();
      await guest.next();

      host.socket.send(JSON.stringify({ v: 1, type: 'joinQueue', gameId: 'tic-tac-toe' }));
      const queued = await nextOfType(host, 'queueJoined');
      expect(queued.position).toBe(1);

      guest.socket.send(JSON.stringify({ v: 1, type: 'joinQueue', gameId: 'tic-tac-toe' }));
      const hostMatched = await nextOfType(host, 'queueMatched');
      const guestMatched = await nextOfType(guest, 'queueMatched');
      expect(hostMatched.code).toBe(guestMatched.code);
      expect(hostMatched.gameId).toBe('tic-tac-toe');

      const start = await nextOfType(host, 'matchStart');
      expect(start.match.code).toBe(hostMatched.code);
      expect(start.match.seats).toHaveLength(2);
    } finally {
      await host.close();
      await guest.close();
      await app.close();
    }
  });

  it('does not match a player who cancels the queue', async () => {
    const { app, url } = await startServer();
    const host = createClient(url);
    const guest = createClient(url);

    try {
      await host.open();
      await host.next();
      await guest.open();
      await guest.next();

      host.socket.send(JSON.stringify({ v: 1, type: 'joinQueue', gameId: 'tic-tac-toe' }));
      await nextOfType(host, 'queueJoined');
      host.socket.send(JSON.stringify({ v: 1, type: 'cancelQueue' }));
      await nextOfType(host, 'queueLeft');

      guest.socket.send(JSON.stringify({ v: 1, type: 'joinQueue', gameId: 'tic-tac-toe' }));
      const queued = await nextOfType(guest, 'queueJoined');
      expect(queued.position).toBe(1);
    } finally {
      await host.close();
      await guest.close();
      await app.close();
    }
  });

  it('answers ping with pong and exposes an HTTP guest-session endpoint', async () => {
    const { app, url } = await startServer();
    const client = createClient(url);

    try {
      const response = await app.inject({ method: 'GET', url: '/api/guest-session' });
      expect(response.statusCode).toBe(200);
      const session = response.json() as { playerId: string; token: string };
      expect(session.playerId.length).toBeGreaterThan(0);
      expect(session.token.length).toBeGreaterThan(0);

      await client.open();
      await client.next();
      client.socket.send(JSON.stringify({ v: 1, type: 'ping' }));
      const pong = await client.next();
      expect(pong.type).toBe('pong');
    } finally {
      await client.close();
      await app.close();
    }
  });
});
