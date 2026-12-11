import { randomInt, randomUUID } from 'node:crypto';
import type {
  PlayerIndex,
  RoomConfig,
  RoomPlayer,
  RoomSpectator,
  RoomStatus,
  RoomSummary,
  RoomVisibility,
  ServerErrorCode,
  TimeControl,
} from '@game-board-arena/protocol';

/** Player state stored inside a room. */
export interface RoomPlayerState extends RoomPlayer {
  readonly joinedAt: number;
  disconnectDeadline: number | null;
}

/** Spectator state stored inside a room. */
export interface RoomSpectatorState extends RoomSpectator {
  readonly joinedAt: number;
}

/** A live room managed by the in-memory store. */
export interface Room {
  readonly code: string;
  readonly gameId: string;
  readonly visibility: RoomVisibility;
  status: RoomStatus;
  hostId: string;
  readonly players: RoomPlayerState[];
  readonly spectators: RoomSpectatorState[];
  readonly timeControl: TimeControl | null;
  readonly allowSpectators: boolean;
  readonly firstPlayer: 'host' | 'guest' | 'random';
  matchId: string | null;
  readonly createdAt: number;
  updatedAt: number;
  drawOffer: { readonly from: string; readonly expiresAt: number } | null;
}

export interface RoomPlayerIdentity {
  readonly playerId: string;
  readonly displayName: string;
}

export interface CreateRoomInput {
  readonly host: RoomPlayerIdentity;
  readonly gameId: string;
  readonly visibility?: RoomVisibility;
  readonly config?: RoomConfig;
}

export interface LeaveRoomResult {
  readonly room: Room | null;
  readonly destroyed: boolean;
  readonly wasPlaying: boolean;
  readonly forfeitedPlayerId: string | null;
}

export interface StartMatchResult {
  readonly room: Room;
  readonly matchId: string;
}

/** Errors raised by the room store, carrying a protocol error code. */
export class RoomError extends Error {
  readonly code: ServerErrorCode;

  constructor(code: ServerErrorCode, message: string) {
    super(message);
    this.name = 'RoomError';
    this.code = code;
  }
}

/** Storage contract for rooms so a distributed store can replace the in-memory one. */
export interface RoomStore {
  createRoom(input: CreateRoomInput): Room;
  getRoom(code: string): Room | null;
  findRoomForPlayer(playerId: string): Room | null;
  joinRoom(code: string, player: RoomPlayerIdentity): Room;
  leaveRoom(code: string, playerId: string): LeaveRoomResult;
  setReady(code: string, playerId: string, ready: boolean): Room;
  startMatch(code: string, playerId: string): StartMatchResult;
  markMatchFinished(code: string, matchId?: string): Room;
  listPublic(gameId?: string): readonly Room[];
  addSpectator(code: string, spectator: RoomPlayerIdentity): Room;
  removeSpectator(code: string, playerId: string): Room | null;
  setConnected(playerId: string, connected: boolean): readonly Room[];
  gc(now?: number): readonly string[];
}

export interface RoomManagerOptions {
  readonly now?: () => number;
  readonly codeGenerator?: () => string;
  readonly matchIdGenerator?: () => string;
  readonly waitingTtlMs?: number;
  readonly finishedTtlMs?: number;
  readonly playingTtlMs?: number;
  readonly maxRooms?: number;
  readonly maxRoomsPerPlayer?: number;
  readonly maxSpectators?: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_WAITING_TTL_MS = 30 * 60 * 1000;
const DEFAULT_FINISHED_TTL_MS = 10 * 60 * 1000;
const DEFAULT_PLAYING_TTL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_MAX_ROOMS = 10_000;
const DEFAULT_MAX_ROOMS_PER_PLAYER = 1;
const DEFAULT_MAX_SPECTATORS = 10;

/** Generates a six-character code without ambiguous characters. */
export function generateRoomCode(): string {
  let code = '';
  for (let index = 0; index < 6; index += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)] ?? 'A';
  }
  return code;
}

/** Projects a room onto the public protocol snapshot. */
export function toRoomSummary(room: Room): RoomSummary {
  return {
    code: room.code,
    gameId: room.gameId,
    visibility: room.visibility,
    status: room.status,
    hostId: room.hostId,
    players: room.players.map((player) => ({
      playerId: player.playerId,
      displayName: player.displayName,
      seat: player.seat,
      ready: player.ready,
      connected: player.connected,
    })),
    maxPlayers: 2,
    spectators: room.spectators.map((spectator) => ({
      playerId: spectator.playerId,
      displayName: spectator.displayName,
      connected: spectator.connected,
    })),
    timeControl: room.timeControl,
    allowSpectators: room.allowSpectators,
    matchId: room.matchId,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

/**
 * In-memory room lifecycle manager.
 *
 * The manager deliberately owns no sockets or game rules. It assigns seats,
 * enforces host/ready/start rules, and exposes a {@link RoomStore} interface so
 * a Redis/persistent implementation can be introduced later.
 */
export class InMemoryRoomManager implements RoomStore {
  readonly #rooms = new Map<string, Room>();
  readonly #now: () => number;
  readonly #codeGenerator: () => string;
  readonly #matchIdGenerator: () => string;
  readonly #waitingTtlMs: number;
  readonly #finishedTtlMs: number;
  readonly #playingTtlMs: number;
  readonly #maxRooms: number;
  readonly #maxRoomsPerPlayer: number;
  readonly #maxSpectators: number;

  constructor(options: RoomManagerOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#codeGenerator = options.codeGenerator ?? generateRoomCode;
    this.#matchIdGenerator = options.matchIdGenerator ?? randomUUID;
    this.#waitingTtlMs = options.waitingTtlMs ?? DEFAULT_WAITING_TTL_MS;
    this.#finishedTtlMs = options.finishedTtlMs ?? DEFAULT_FINISHED_TTL_MS;
    this.#playingTtlMs = options.playingTtlMs ?? DEFAULT_PLAYING_TTL_MS;
    this.#maxRooms = options.maxRooms ?? DEFAULT_MAX_ROOMS;
    this.#maxRoomsPerPlayer = options.maxRoomsPerPlayer ?? DEFAULT_MAX_ROOMS_PER_PLAYER;
    this.#maxSpectators = options.maxSpectators ?? DEFAULT_MAX_SPECTATORS;
  }

  get size(): number {
    return this.#rooms.size;
  }

  createRoom(input: CreateRoomInput): Room {
    if (this.#rooms.size >= this.#maxRooms) {
      throw new RoomError('ROOM_FULL', 'The server room limit has been reached');
    }
    if (this.findRoomForPlayer(input.host.playerId)) {
      throw new RoomError('ALREADY_IN_ROOM', 'Leave your current room before creating another');
    }

    const code = this.#allocateCode();
    const now = this.#now();
    const host: RoomPlayerState = {
      playerId: input.host.playerId,
      displayName: input.host.displayName,
      seat: 0,
      ready: false,
      connected: true,
      joinedAt: now,
      disconnectDeadline: null,
    };
    const room: Room = {
      code,
      gameId: input.gameId,
      visibility: input.visibility ?? 'public',
      status: 'waiting',
      hostId: host.playerId,
      players: [host],
      spectators: [],
      timeControl: input.config?.timeControl ?? null,
      allowSpectators: input.config?.allowSpectators ?? true,
      firstPlayer: input.config?.firstPlayer ?? 'host',
      matchId: null,
      createdAt: now,
      updatedAt: now,
      drawOffer: null,
    };
    this.#rooms.set(code, room);
    return room;
  }

  getRoom(code: string): Room | null {
    return this.#rooms.get(code.toUpperCase()) ?? null;
  }

  findRoomForPlayer(playerId: string): Room | null {
    for (const room of this.#rooms.values()) {
      if (room.players.some((player) => player.playerId === playerId)) {
        return room;
      }
    }
    return null;
  }

  joinRoom(code: string, player: RoomPlayerIdentity): Room {
    const room = this.#requireRoom(code);
    const existing = room.players.find((candidate) => candidate.playerId === player.playerId);
    if (existing) {
      existing.displayName = player.displayName;
      existing.connected = true;
      existing.disconnectDeadline = null;
      room.updatedAt = this.#now();
      return room;
    }

    if (room.status === 'playing' || room.status === 'finished') {
      throw new RoomError('ROOM_FULL', 'This room is no longer accepting players');
    }
    if (room.players.length >= 2) {
      throw new RoomError('ROOM_FULL', 'This room already has two players');
    }

    const otherRoom = this.findRoomForPlayer(player.playerId);
    if (otherRoom && otherRoom.code !== room.code) {
      throw new RoomError('ALREADY_IN_ROOM', 'Leave your current room before joining another');
    }
    if (this.#playerRoomCount(player.playerId) >= this.#maxRoomsPerPlayer) {
      throw new RoomError('ALREADY_IN_ROOM', 'You have reached the room limit');
    }

    const now = this.#now();
    const seat = room.players.some((candidate) => candidate.seat === 0) ? 1 : 0;
    room.players.push({
      playerId: player.playerId,
      displayName: player.displayName,
      seat: seat as PlayerIndex,
      ready: false,
      connected: true,
      joinedAt: now,
      disconnectDeadline: null,
    });
    room.players.sort((left, right) => left.seat - right.seat);
    room.status = this.#readyStatus(room);
    room.updatedAt = now;
    return room;
  }

  leaveRoom(code: string, playerId: string): LeaveRoomResult {
    const room = this.#requireRoom(code);
    const index = room.players.findIndex((player) => player.playerId === playerId);
    if (index === -1) {
      throw new RoomError('NOT_IN_ROOM', 'You are not a player in this room');
    }

    const wasPlaying = room.status === 'playing';
    room.players.splice(index, 1);
    const now = this.#now();
    room.updatedAt = now;

    if (room.players.length === 0) {
      this.#rooms.delete(room.code);
      return {
        room: null,
        destroyed: true,
        wasPlaying,
        forfeitedPlayerId: wasPlaying ? playerId : null,
      };
    }

    if (room.hostId === playerId) {
      room.hostId = room.players[0]?.playerId ?? room.hostId;
    }
    if (wasPlaying) {
      room.status = 'finished';
    } else {
      for (const player of room.players) {
        player.ready = false;
      }
      room.status = 'waiting';
      room.matchId = null;
    }
    return {
      room,
      destroyed: false,
      wasPlaying,
      forfeitedPlayerId: wasPlaying ? playerId : null,
    };
  }

  setReady(code: string, playerId: string, ready: boolean): Room {
    const room = this.#requireRoom(code);
    if (room.status === 'playing' || room.status === 'finished') {
      throw new RoomError('MATCH_OVER', 'The room is no longer accepting ready changes');
    }
    const player = room.players.find((candidate) => candidate.playerId === playerId);
    if (!player) {
      throw new RoomError('NOT_IN_ROOM', 'You are not a player in this room');
    }
    player.ready = ready;
    room.status = this.#readyStatus(room);
    room.updatedAt = this.#now();
    return room;
  }

  startMatch(code: string, playerId: string): StartMatchResult {
    const room = this.#requireRoom(code);
    if (room.hostId !== playerId) {
      throw new RoomError('NOT_HOST', 'Only the host can start the match');
    }
    if (room.status === 'playing' && room.matchId) {
      return { room, matchId: room.matchId };
    }
    if (room.players.length !== 2) {
      throw new RoomError('NOT_READY', 'Two players are required to start');
    }
    if (!room.players.every((player) => player.ready)) {
      throw new RoomError('NOT_READY', 'Both players must be ready');
    }

    const matchId = this.#matchIdGenerator();
    room.status = 'playing';
    room.matchId = matchId;
    room.drawOffer = null;
    room.updatedAt = this.#now();
    return { room, matchId };
  }

  markMatchFinished(code: string, matchId?: string): Room {
    const room = this.#requireRoom(code);
    if (matchId && room.matchId && room.matchId !== matchId) {
      return room;
    }
    room.status = 'finished';
    room.drawOffer = null;
    room.updatedAt = this.#now();
    return room;
  }

  listPublic(gameId?: string): readonly Room[] {
    return Array.from(this.#rooms.values())
      .filter(
        (room) =>
          room.visibility === 'public' &&
          (room.status === 'waiting' || room.status === 'ready') &&
          room.players.length < 2 &&
          (gameId === undefined || room.gameId === gameId),
      )
      .sort((left, right) => left.createdAt - right.createdAt);
  }

  addSpectator(code: string, spectator: RoomPlayerIdentity): Room {
    const room = this.#requireRoom(code);
    if (!room.allowSpectators) {
      throw new RoomError('SPECTATORS_DISABLED', 'Spectators are disabled for this room');
    }
    if (room.players.some((player) => player.playerId === spectator.playerId)) {
      return room;
    }
    const existing = room.spectators.find((candidate) => candidate.playerId === spectator.playerId);
    if (existing) {
      existing.connected = true;
      room.updatedAt = this.#now();
      return room;
    }
    if (room.spectators.length >= this.#maxSpectators) {
      throw new RoomError('SPECTATOR_LIMIT', 'This room has reached its spectator limit');
    }
    room.spectators.push({
      playerId: spectator.playerId,
      displayName: spectator.displayName,
      connected: true,
      joinedAt: this.#now(),
    });
    room.updatedAt = this.#now();
    return room;
  }

  removeSpectator(code: string, playerId: string): Room | null {
    const room = this.#rooms.get(code.toUpperCase());
    if (!room) {
      return null;
    }
    const index = room.spectators.findIndex((spectator) => spectator.playerId === playerId);
    if (index === -1) {
      return room;
    }
    room.spectators.splice(index, 1);
    room.updatedAt = this.#now();
    return room;
  }

  setConnected(playerId: string, connected: boolean): readonly Room[] {
    const affected: Room[] = [];
    for (const room of this.#rooms.values()) {
      let changed = false;
      for (const player of room.players) {
        if (player.playerId === playerId && player.connected !== connected) {
          player.connected = connected;
          player.disconnectDeadline = connected ? null : null;
          changed = true;
        }
      }
      for (const spectator of room.spectators) {
        if (spectator.playerId === playerId && spectator.connected !== connected) {
          spectator.connected = connected;
          changed = true;
        }
      }
      if (changed) {
        room.updatedAt = this.#now();
        affected.push(room);
      }
    }
    return affected;
  }

  gc(now: number = this.#now()): readonly string[] {
    const removed: string[] = [];
    for (const [code, room] of this.#rooms.entries()) {
      const age = now - room.updatedAt;
      const expired =
        ((room.status === 'waiting' || room.status === 'ready') && age > this.#waitingTtlMs) ||
        (room.status === 'finished' && age > this.#finishedTtlMs) ||
        (room.status === 'playing' && age > this.#playingTtlMs);
      if (expired) {
        this.#rooms.delete(code);
        removed.push(code);
      }
    }
    return removed;
  }

  #requireRoom(code: string): Room {
    const room = this.#rooms.get(code.toUpperCase());
    if (!room) {
      throw new RoomError('ROOM_NOT_FOUND', `No room exists with code ${code.toUpperCase()}`);
    }
    return room;
  }

  #allocateCode(): string {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const code = this.#codeGenerator().toUpperCase();
      if (/^[A-Z0-9]{6}$/.test(code) && !this.#rooms.has(code)) {
        return code;
      }
    }
    throw new RoomError('INTERNAL_ERROR', 'Could not allocate a unique room code');
  }

  #readyStatus(room: Room): 'waiting' | 'ready' {
    return room.players.length === 2 && room.players.every((player) => player.ready)
      ? 'ready'
      : 'waiting';
  }

  #playerRoomCount(playerId: string): number {
    let count = 0;
    for (const room of this.#rooms.values()) {
      if (room.players.some((player) => player.playerId === playerId)) {
        count += 1;
      }
    }
    return count;
  }
}
