import type { ServerMessage } from '@game-board-arena/protocol';
import type { WebSocket } from 'ws';

/** Invalid messages tolerated inside one abuse window before the socket closes. */
export const MAX_INVALID_MESSAGES = 5;
/** Length of the abuse window in milliseconds. */
export const INVALID_MESSAGE_WINDOW_MS = 10_000;

/** A live WebSocket connection owned by one guest identity. */
export interface ClientConnection {
  readonly playerId: string;
  readonly displayName: string;
  readonly socket: WebSocket;
  readonly ip: string;
  readonly connectedAt: number;
  /** Room codes this connection is currently subscribed to. */
  readonly rooms: Set<string>;
  /** Room codes this connection is spectating. */
  readonly spectating: Set<string>;
  alive: boolean;
  invalidMessages: number;
  lastInvalidAt: number;
}

export interface RegisterConnectionOptions {
  readonly playerId: string;
  readonly displayName: string;
  readonly socket: WebSocket;
  readonly ip: string;
  readonly now?: () => number;
}

/**
 * In-memory registry of live connections.
 *
 * Reconnecting with the same signed guest token replaces the previous socket,
 * which restores identity while guaranteeing that only one live socket can act
 * for a player at a time.
 */
export class ConnectionRegistry {
  readonly #connections = new Map<string, ClientConnection>();

  register(options: RegisterConnectionOptions): {
    connection: ClientConnection;
    replaced: boolean;
  } {
    const existing = this.#connections.get(options.playerId);
    if (existing) {
      try {
        existing.socket.close(4001, 'Replaced by a newer connection');
      } catch {
        // The socket may already be closing.
      }
    }

    const connection: ClientConnection = {
      playerId: options.playerId,
      displayName: options.displayName,
      socket: options.socket,
      ip: options.ip,
      connectedAt: (options.now ?? Date.now)(),
      rooms: new Set(),
      spectating: new Set(),
      alive: true,
      invalidMessages: 0,
      lastInvalidAt: 0,
    };
    this.#connections.set(options.playerId, connection);
    return { connection, replaced: existing !== undefined };
  }

  unregister(playerId: string, socket: WebSocket): ClientConnection | null {
    const current = this.#connections.get(playerId);
    if (!current || current.socket !== socket) {
      return null;
    }
    this.#connections.delete(playerId);
    return current;
  }

  get(playerId: string): ClientConnection | null {
    return this.#connections.get(playerId) ?? null;
  }

  has(playerId: string): boolean {
    return this.#connections.has(playerId);
  }

  list(): readonly ClientConnection[] {
    return Array.from(this.#connections.values());
  }

  get size(): number {
    return this.#connections.size;
  }

  send(playerId: string, message: ServerMessage): boolean {
    const connection = this.#connections.get(playerId);
    if (!connection) {
      return false;
    }
    return this.sendRaw(connection, JSON.stringify(message));
  }

  sendRaw(connection: ClientConnection, raw: string): boolean {
    try {
      if (connection.socket.readyState !== connection.socket.OPEN) {
        return false;
      }
      connection.socket.send(raw);
      return true;
    } catch {
      return false;
    }
  }

  broadcast(playerIds: Iterable<string>, message: ServerMessage): void {
    const raw = JSON.stringify(message);
    for (const playerId of playerIds) {
      const connection = this.#connections.get(playerId);
      if (connection) {
        this.sendRaw(connection, raw);
      }
    }
  }

  /**
   * Records a protocol violation.
   *
   * Returns `true` when the connection exceeded the tolerance and the caller
   * must close the socket.
   */
  recordInvalidMessage(connection: ClientConnection, now: number): boolean {
    if (now - connection.lastInvalidAt > INVALID_MESSAGE_WINDOW_MS) {
      connection.invalidMessages = 0;
    }
    connection.invalidMessages += 1;
    connection.lastInvalidAt = now;
    return connection.invalidMessages > MAX_INVALID_MESSAGES;
  }

  clear(): void {
    for (const connection of this.#connections.values()) {
      try {
        connection.socket.close(1001, 'Server shutting down');
      } catch {
        // Ignore sockets that are already closed.
      }
    }
    this.#connections.clear();
  }
}
