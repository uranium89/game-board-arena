import websocket from '@fastify/websocket';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import {
  PROTOCOL_VERSION,
  parseClientMessage,
  type ClientMessage,
  type ServerErrorCode,
  type ServerMessage,
} from '@game-board-arena/protocol';
import { hasGame, registerBuiltInGames } from '@game-board-arena/game-engine';
import type { ServerConfig } from '../config.js';
import { createGuestSessionService, type GuestSessionService } from './guest.js';
import { ConnectionRegistry, type ClientConnection } from './registry.js';
import { MatchCreationError, MatchRunner, type OnlineMatch } from './match.js';
import { QuickMatchQueue, QueueError, type QueueEntry } from './queue.js';
import {
  InMemoryRoomManager,
  RoomError,
  toRoomSummary,
  type Room,
  type RoomStore,
} from './rooms.js';

registerBuiltInGames();

/** Context passed to room/match handlers when a client message arrives. */
export interface RealtimeMessageContext {
  readonly connection: ClientConnection;
  readonly message: ClientMessage;
}

export interface RealtimeOptions {
  readonly sessionService?: GuestSessionService;
  readonly registry?: ConnectionRegistry;
  readonly rooms?: RoomStore;
  readonly matchRunner?: MatchRunner;
  readonly queue?: QuickMatchQueue;
  readonly now?: () => number;
  /**
   * Optional room/match message handler. Returning `true` means the message was
   * handled; returning `false` produces a generic error response.
   */
  readonly onMessage?: (context: RealtimeMessageContext) => boolean;
  readonly onDisconnect?: (connection: ClientConnection) => void;
}

function rawDataToString(data: unknown): string {
  if (typeof data === 'string') {
    return data;
  }
  if (Buffer.isBuffer(data)) {
    return data.toString('utf8');
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data as Buffer[]).toString('utf8');
  }
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data).toString('utf8');
  }
  return String(data);
}

function tokenFromRequest(request: FastifyRequest): string | null {
  try {
    const url = new URL(request.raw.url ?? '/ws', 'http://localhost');
    return url.searchParams.get('token');
  } catch {
    return null;
  }
}

/**
 * Fastify WebSocket gateway.
 *
 * The gateway owns guest identity, connection lifecycle, heartbeat, message
 * size limits, and the protocol abuse budget. Room and match orchestration is
 * layered on top through {@link RealtimeOptions.onMessage}.
 */
export class RealtimeGateway {
  readonly config: ServerConfig;
  readonly registry: ConnectionRegistry;
  readonly sessions: GuestSessionService;
  readonly rooms: RoomStore;
  readonly matchRunner: MatchRunner;
  readonly queue: QuickMatchQueue;
  readonly #matches = new Map<string, OnlineMatch>();
  readonly #now: () => number;
  readonly #options: RealtimeOptions;
  readonly #heartbeat: NodeJS.Timeout | null = null;
  readonly #queueTimer: NodeJS.Timeout | null = null;
  #closed = false;

  constructor(config: ServerConfig, options: RealtimeOptions = {}) {
    this.config = config;
    this.#options = options;
    this.#now = options.now ?? Date.now;
    this.registry = options.registry ?? new ConnectionRegistry();
    this.rooms =
      options.rooms ??
      new InMemoryRoomManager({
        now: this.#now,
      });
    this.matchRunner =
      options.matchRunner ??
      new MatchRunner({
        now: this.#now,
      });
    this.queue = options.queue ?? new QuickMatchQueue({ now: this.#now });
    this.sessions =
      options.sessionService ??
      createGuestSessionService({
        secret: config.GUEST_TOKEN_SECRET,
        ttlMs: config.GUEST_TOKEN_TTL_SECONDS * 1000,
        now: this.#now,
      });

    this.#heartbeat = setInterval(() => {
      this.heartbeat();
    }, config.WS_HEARTBEAT_MS);
    this.#heartbeat.unref?.();

    this.#queueTimer = setInterval(() => {
      this.expireQueue();
    }, 1_000);
    this.#queueTimer.unref?.();
  }

  register(app: FastifyInstance): void {
    // The WebSocket plugin must be registered before its routes so Fastify
    // installs the upgrade hook before matching `/ws`.
    void app.register(async (instance) => {
      await instance.register(websocket, {
        options: {
          maxPayload: this.config.WS_MAX_MESSAGE_BYTES,
        },
      });

      instance.get('/api/guest-session', async () => {
        const session = this.sessions.create();
        return {
          playerId: session.playerId,
          displayName: session.displayName,
          token: session.token,
        };
      });

      instance.get('/ws', { websocket: true }, (socket, request) => {
        this.handleConnection(socket, request);
      });
    });

    app.addHook('onClose', async () => {
      this.close();
    });
  }

  /** Returns the live connection for a player, if any. */
  getConnection(playerId: string): ClientConnection | null {
    return this.registry.get(playerId);
  }

  /** Returns the authoritative match for a room code, if one has started. */
  getMatch(code: string): OnlineMatch | null {
    return this.#matches.get(code.toUpperCase()) ?? null;
  }

  /** Sends a typed message to one player. */
  send(playerId: string, message: ServerMessage): boolean {
    return this.registry.send(playerId, message);
  }

  /** Sends a typed message on a specific socket. */
  sendTo(connection: ClientConnection, message: ServerMessage): boolean {
    return this.registry.sendRaw(connection, JSON.stringify(message));
  }

  /** Sends a typed error to one connection. */
  sendError(
    connection: ClientConnection,
    code: ServerErrorCode,
    message: string,
    reqId?: string,
  ): void {
    this.sendTo(connection, {
      v: PROTOCOL_VERSION,
      type: 'error',
      code,
      message,
      ...(reqId ? { reqId } : {}),
    });
  }

  /** Stops heartbeat and closes every tracked socket. */
  close(): void {
    if (this.#closed) {
      return;
    }
    this.#closed = true;
    if (this.#heartbeat) {
      clearInterval(this.#heartbeat);
    }
    if (this.#queueTimer) {
      clearInterval(this.#queueTimer);
    }
    this.queue.clear();
    this.#matches.clear();
    this.registry.clear();
  }

  private handleConnection(socket: WebSocket, request: FastifyRequest): void {
    const rawToken = tokenFromRequest(request);
    const verified = rawToken ? this.sessions.verify(rawToken) : null;
    const session = verified ? this.sessions.refresh(verified) : this.sessions.create();
    const { connection } = this.registry.register({
      playerId: session.playerId,
      displayName: session.displayName,
      socket,
      ip: request.ip,
      now: this.#now,
    });

    socket.on('pong', () => {
      connection.alive = true;
    });

    socket.on('message', (data) => {
      this.handleRawMessage(connection, data);
    });

    socket.on('close', () => {
      const removed = this.registry.unregister(connection.playerId, connection.socket);
      if (removed) {
        this.queue.cancel(removed.playerId);
        for (const room of this.rooms.setConnected(removed.playerId, false)) {
          this.broadcastRoom(room);
        }
        this.#options.onDisconnect?.(removed);
      }
    });

    socket.on('error', () => {
      // `close` performs identity cleanup; avoid noisy logs for client resets.
    });

    this.sendTo(connection, {
      v: PROTOCOL_VERSION,
      type: 'welcome',
      playerId: session.playerId,
      displayName: session.displayName,
      token: session.token,
      reconnect: verified !== null,
    });
  }

  private handleRawMessage(connection: ClientConnection, data: unknown): void {
    const raw = rawDataToString(data);
    if (Buffer.byteLength(raw, 'utf8') > this.config.WS_MAX_MESSAGE_BYTES) {
      this.registry.recordInvalidMessage(connection, this.#now());
      this.sendError(connection, 'OVERSIZED', 'Message exceeds the configured size limit');
      connection.socket.close(1009, 'Message too large');
      return;
    }

    const parsed = parseClientMessage(raw);
    if (!parsed.ok) {
      const close = this.registry.recordInvalidMessage(connection, this.#now());
      this.sendError(connection, parsed.error.code, parsed.error.message);
      if (close) {
        connection.socket.close(1008, 'Repeated protocol violations');
      }
      return;
    }

    const handled = this.handleClientMessage(connection, parsed.value);
    if (!handled) {
      this.sendError(
        connection,
        'INTERNAL_ERROR',
        `Message type ${parsed.value.type} is not available`,
        parsed.value.reqId,
      );
    }
  }

  private handleClientMessage(connection: ClientConnection, message: ClientMessage): boolean {
    switch (message.type) {
      case 'ping':
        this.sendTo(connection, {
          v: PROTOCOL_VERSION,
          type: 'pong',
          time: this.#now(),
          ...(message.reqId ? { reqId: message.reqId } : {}),
        });
        return true;
      case 'createRoom':
        this.handleCreateRoom(connection, message);
        return true;
      case 'joinRoom':
        this.handleJoinRoom(connection, message);
        return true;
      case 'leaveRoom':
        this.handleLeaveRoom(connection, message);
        return true;
      case 'setReady':
        this.handleSetReady(connection, message);
        return true;
      case 'startMatch':
        this.handleStartMatch(connection, message);
        return true;
      case 'move':
        this.handleMove(connection, message);
        return true;
      case 'joinQueue':
        this.handleJoinQueue(connection, message);
        return true;
      case 'cancelQueue':
        this.handleCancelQueue(connection, message);
        return true;
      case 'listRooms':
        this.sendRoomList(connection, message.gameId);
        return true;
      case 'resume':
        this.handleResume(connection, message.code, message.reqId);
        return true;
      default:
        return this.#options.onMessage?.({ connection, message }) ?? false;
    }
  }

  private handleCreateRoom(
    connection: ClientConnection,
    message: Extract<ClientMessage, { type: 'createRoom' }>,
  ): void {
    if (!hasGame(message.gameId)) {
      this.sendError(
        connection,
        'INVALID_MESSAGE',
        `Unknown game ${message.gameId}`,
        message.reqId,
      );
      return;
    }
    this.queue.cancel(connection.playerId);
    try {
      const room = this.rooms.createRoom({
        host: {
          playerId: connection.playerId,
          displayName: connection.displayName,
        },
        gameId: message.gameId,
        visibility: message.visibility,
        config: message.config,
      });
      connection.rooms.add(room.code);
      this.sendRoomSnapshot(connection, room);
      this.broadcastPublicRooms(message.gameId);
    } catch (error) {
      this.handleRoomError(connection, error, message.reqId);
    }
  }

  private handleJoinRoom(
    connection: ClientConnection,
    message: Extract<ClientMessage, { type: 'joinRoom' }>,
  ): void {
    this.queue.cancel(connection.playerId);
    try {
      const room = this.rooms.joinRoom(message.code, {
        playerId: connection.playerId,
        displayName: connection.displayName,
      });
      connection.rooms.add(room.code);
      this.sendRoomSnapshot(connection, room);
      this.broadcastRoom(room);
      this.broadcastPublicRooms(room.gameId);
    } catch (error) {
      this.handleRoomError(connection, error, message.reqId);
    }
  }

  private handleLeaveRoom(
    connection: ClientConnection,
    message: Extract<ClientMessage, { type: 'leaveRoom' }>,
  ): void {
    try {
      const result = this.rooms.leaveRoom(message.code, connection.playerId);
      connection.rooms.delete(message.code);
      if (result.wasPlaying && result.forfeitedPlayerId) {
        const match = this.#matches.get(message.code);
        if (match && result.room) {
          this.matchRunner.forfeit(match, result.forfeitedPlayerId, 'forfeit');
          this.finishMatch(result.room, match);
        }
      }
      if (result.room) {
        this.broadcastRoom(result.room);
        this.broadcastPublicRooms(result.room.gameId);
      } else {
        this.#matches.delete(message.code);
        this.broadcastPublicRooms();
      }
    } catch (error) {
      this.handleRoomError(connection, error, message.reqId);
    }
  }

  private handleSetReady(
    connection: ClientConnection,
    message: Extract<ClientMessage, { type: 'setReady' }>,
  ): void {
    try {
      const room = this.rooms.setReady(message.code, connection.playerId, message.ready);
      this.broadcastRoom(room);
      this.broadcastPublicRooms(room.gameId);
    } catch (error) {
      this.handleRoomError(connection, error, message.reqId);
    }
  }

  private handleStartMatch(
    connection: ClientConnection,
    message: Extract<ClientMessage, { type: 'startMatch' }>,
  ): void {
    try {
      const result = this.rooms.startMatch(message.code, connection.playerId);
      this.startRoomMatch(result.room);
    } catch (error) {
      this.handleRoomError(connection, error, message.reqId);
    }
  }

  private startRoomMatch(room: Room): void {
    const matchId = room.matchId;
    if (!matchId) {
      throw new RoomError('MATCH_NOT_FOUND', 'The room has no active match');
    }
    let match = this.#matches.get(room.code);
    if (!match || match.id !== matchId) {
      match = this.createMatch(room, matchId);
      this.#matches.set(room.code, match);
    }
    this.broadcastRoom(room);
    this.broadcastToRoom(room, this.matchRunner.matchStart(match));
    this.broadcastPublicRooms(room.gameId);
  }

  private handleJoinQueue(
    connection: ClientConnection,
    message: Extract<ClientMessage, { type: 'joinQueue' }>,
  ): void {
    if (!hasGame(message.gameId)) {
      this.sendError(connection, 'INVALID_MESSAGE', `Unknown game ${message.gameId}`);
      return;
    }
    if (this.rooms.findRoomForPlayer(connection.playerId)) {
      this.sendError(connection, 'ALREADY_IN_ROOM', 'Leave your room before matchmaking');
      return;
    }

    try {
      const result = this.queue.join({
        playerId: connection.playerId,
        displayName: connection.displayName,
        gameId: message.gameId,
        now: this.#now(),
      });
      if (result.type === 'queued') {
        this.sendTo(connection, {
          v: PROTOCOL_VERSION,
          type: 'queueJoined',
          gameId: result.entry.gameId,
          position: result.position,
          fallbackAt: result.entry.fallbackAt,
          ...(message.reqId ? { reqId: message.reqId } : {}),
        });
        return;
      }
      this.pairQueuedPlayers(result.gameId, result.players);
    } catch (error) {
      if (error instanceof QueueError) {
        this.sendError(connection, error.code, error.message, message.reqId);
        return;
      }
      this.sendError(connection, 'INTERNAL_ERROR', 'Matchmaking failed', message.reqId);
    }
  }

  private handleCancelQueue(
    connection: ClientConnection,
    message: Extract<ClientMessage, { type: 'cancelQueue' }>,
  ): void {
    const entry = this.queue.cancel(connection.playerId);
    if (!entry) {
      this.sendError(connection, 'QUEUE_NOT_JOINED', 'You are not in a matchmaking queue');
      return;
    }
    this.sendTo(connection, {
      v: PROTOCOL_VERSION,
      type: 'queueLeft',
      gameId: entry.gameId,
      ...(message.reqId ? { reqId: message.reqId } : {}),
    });
  }

  private pairQueuedPlayers(gameId: string, players: readonly [QueueEntry, QueueEntry]): void {
    const [first, second] = players;
    try {
      const room = this.rooms.createRoom({
        host: { playerId: first.playerId, displayName: first.displayName },
        gameId,
        visibility: 'private',
      });
      this.rooms.joinRoom(room.code, {
        playerId: second.playerId,
        displayName: second.displayName,
      });
      this.rooms.setReady(room.code, first.playerId, true);
      this.rooms.setReady(room.code, second.playerId, true);
      const started = this.rooms.startMatch(room.code, first.playerId);

      for (const entry of players) {
        const connection = this.registry.get(entry.playerId);
        if (!connection) {
          continue;
        }
        connection.rooms.add(room.code);
        this.sendTo(connection, {
          v: PROTOCOL_VERSION,
          type: 'queueMatched',
          code: room.code,
          gameId,
        });
        this.sendRoomSnapshot(connection, started.room);
      }
      this.startRoomMatch(started.room);
    } catch (error) {
      for (const entry of players) {
        const connection = this.registry.get(entry.playerId);
        if (connection) {
          this.handleRoomError(connection, error);
        }
      }
    }
  }

  private expireQueue(): void {
    for (const entry of this.queue.checkFallback(this.#now())) {
      const connection = this.registry.get(entry.playerId);
      if (connection) {
        this.sendTo(connection, {
          v: PROTOCOL_VERSION,
          type: 'queueFallback',
          gameId: entry.gameId,
        });
      }
    }
  }

  private handleMove(
    connection: ClientConnection,
    message: Extract<ClientMessage, { type: 'move' }>,
  ): void {
    const room = this.rooms.getRoom(message.code);
    const match = this.#matches.get(message.code);
    if (!room || !room.matchId || !match || match.id !== room.matchId) {
      this.sendError(connection, 'MATCH_NOT_FOUND', 'No active match exists for this room');
      return;
    }

    if (this.matchRunner.checkTimeout(match)) {
      this.finishMatch(room, match);
      return;
    }

    const outcome = this.matchRunner.applyMove(
      match,
      connection.playerId,
      message.move,
      message.expectedPly,
    );
    if (!outcome.accepted) {
      this.sendTo(connection, {
        v: PROTOCOL_VERSION,
        type: 'moveRejected',
        code: room.code,
        matchId: match.id,
        reason: outcome.reason,
        ply: outcome.ply,
        ...(message.reqId ? { reqId: message.reqId } : {}),
      });
      return;
    }

    this.broadcastToRoom(room, this.matchRunner.stateUpdate(match, outcome.lastMove));
    if (match.result !== null) {
      this.finishMatch(room, match);
    }
  }

  private handleResume(connection: ClientConnection, code: string, reqId?: string): void {
    const room = this.rooms.getRoom(code);
    if (!room) {
      this.sendError(connection, 'ROOM_NOT_FOUND', `No room exists with code ${code}`, reqId);
      return;
    }
    connection.rooms.add(room.code);
    this.sendRoomSnapshot(connection, room);
    const match = this.#matches.get(room.code);
    if (match) {
      this.sendTo(
        connection,
        match.result === null
          ? this.matchRunner.matchStart(match)
          : this.matchRunner.matchEnd(match),
      );
    }
  }

  private createMatch(room: Room, matchId: string): OnlineMatch {
    const players = room.players.map((player) => ({
      playerId: player.playerId,
      displayName: player.displayName,
      seat: player.seat,
    }));
    if (room.firstPlayer === 'guest' || (room.firstPlayer === 'random' && Math.random() < 0.5)) {
      for (const player of players) {
        player.seat = player.seat === 0 ? 1 : 0;
      }
    }
    try {
      return this.matchRunner.createMatch({
        id: matchId,
        code: room.code,
        gameId: room.gameId,
        players,
        timeControl: room.timeControl,
        now: this.#now(),
      });
    } catch (error) {
      if (error instanceof MatchCreationError) {
        throw new RoomError('INTERNAL_ERROR', error.message);
      }
      throw error;
    }
  }

  private finishMatch(room: Room, match: OnlineMatch): void {
    this.rooms.markMatchFinished(room.code, match.id);
    this.broadcastToRoom(room, this.matchRunner.matchEnd(match));
    this.broadcastRoom(room);
    this.broadcastPublicRooms(room.gameId);
  }

  private broadcastToRoom(room: Room, message: ServerMessage): void {
    const raw = JSON.stringify(message);
    for (const player of room.players) {
      const connection = this.registry.get(player.playerId);
      if (connection) {
        this.registry.sendRaw(connection, raw);
      }
    }
    for (const spectator of room.spectators) {
      const connection = this.registry.get(spectator.playerId);
      if (connection) {
        this.registry.sendRaw(connection, raw);
      }
    }
  }

  private sendRoomSnapshot(connection: ClientConnection, room: Room): void {
    const player = room.players.find((candidate) => candidate.playerId === connection.playerId);
    this.sendTo(connection, {
      v: PROTOCOL_VERSION,
      type: 'room',
      room: toRoomSummary(room),
      you: { playerId: connection.playerId, seat: player?.seat ?? null },
    });
  }

  private broadcastRoom(room: Room): void {
    for (const player of room.players) {
      const connection = this.registry.get(player.playerId);
      if (connection) {
        this.sendRoomSnapshot(connection, room);
      }
    }
    for (const spectator of room.spectators) {
      const connection = this.registry.get(spectator.playerId);
      if (connection) {
        this.sendRoomSnapshot(connection, room);
      }
    }
  }

  private sendRoomList(connection: ClientConnection, gameId?: string): void {
    this.sendTo(connection, {
      v: PROTOCOL_VERSION,
      type: 'roomList',
      rooms: this.rooms.listPublic(gameId).map(toRoomSummary),
    });
  }

  private broadcastPublicRooms(gameId?: string): void {
    for (const connection of this.registry.list()) {
      this.sendRoomList(connection, gameId);
    }
  }

  private handleRoomError(connection: ClientConnection, error: unknown, reqId?: string): void {
    if (error instanceof RoomError) {
      this.sendError(connection, error.code, error.message, reqId);
      return;
    }
    this.sendError(
      connection,
      'INTERNAL_ERROR',
      error instanceof Error ? error.message : 'Unexpected room error',
      reqId,
    );
  }

  private heartbeat(): void {
    for (const connection of this.registry.list()) {
      if (!connection.alive) {
        try {
          connection.socket.terminate();
        } catch {
          // Ignore sockets already closing.
        }
        continue;
      }
      connection.alive = false;
      try {
        connection.socket.ping();
      } catch {
        // A ping failure is handled by the next heartbeat or close event.
      }
    }
  }
}

/** Builds and registers the realtime gateway on a Fastify instance. */
export function registerRealtime(
  app: FastifyInstance,
  config: ServerConfig,
  options: RealtimeOptions = {},
): RealtimeGateway {
  const gateway = new RealtimeGateway(config, options);
  gateway.register(app);
  return gateway;
}
