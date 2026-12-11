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
import type { ServerConfig } from '../config.js';
import { createGuestSessionService, type GuestSessionService } from './guest.js';
import { ConnectionRegistry, type ClientConnection } from './registry.js';

/** Context passed to room/match handlers when a client message arrives. */
export interface RealtimeMessageContext {
  readonly connection: ClientConnection;
  readonly message: ClientMessage;
}

export interface RealtimeOptions {
  readonly sessionService?: GuestSessionService;
  readonly registry?: ConnectionRegistry;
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
  readonly #now: () => number;
  readonly #options: RealtimeOptions;
  readonly #heartbeat: NodeJS.Timeout | null = null;
  #closed = false;

  constructor(config: ServerConfig, options: RealtimeOptions = {}) {
    this.config = config;
    this.#options = options;
    this.#now = options.now ?? Date.now;
    this.registry = options.registry ?? new ConnectionRegistry();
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
    if (message.type === 'ping') {
      this.sendTo(connection, {
        v: PROTOCOL_VERSION,
        type: 'pong',
        time: this.#now(),
        ...(message.reqId ? { reqId: message.reqId } : {}),
      });
      return true;
    }

    return this.#options.onMessage?.({ connection, message }) ?? false;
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
