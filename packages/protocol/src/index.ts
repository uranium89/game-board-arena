import { z } from 'zod';

/** Version of the client/server WebSocket protocol. */
export const PROTOCOL_VERSION = 1 as const;

/**
 * Maximum accepted size of a serialized WebSocket message.
 *
 * The gateway enforces the same limit on the socket itself; the parser checks
 * it again so a caller can never accidentally parse an unbounded payload.
 */
export const MAX_MESSAGE_LENGTH = 64 * 1024;

/** Seat index in a two-player match. */
export const PlayerIndexSchema = z.union([z.literal(0), z.literal(1)]);
export type PlayerIndex = z.infer<typeof PlayerIndexSchema>;

/** Stable six-character room code. */
export const RoomCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9]{6}$/, 'Room codes are six letters or digits')
  .transform((value) => value.toUpperCase());

/** Optional client correlation id echoed by the server on errors. */
export const RequestIdSchema = z.string().min(1).max(64);

/** Match result, mirroring the game-engine contract without importing it. */
export const GameResultSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('win'), winner: PlayerIndexSchema }),
  z.object({ kind: z.literal('draw') }),
]);
export type GameResult = z.infer<typeof GameResultSchema>;

/** Public/private room visibility. */
export const RoomVisibilitySchema = z.enum(['public', 'private']);
export type RoomVisibility = z.infer<typeof RoomVisibilitySchema>;

/** Lifecycle status of a room. */
export const RoomStatusSchema = z.enum(['waiting', 'ready', 'playing', 'finished']);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

/** Optional server-timed clock configuration. */
export const TimeControlSchema = z.object({
  mode: z.enum(['per-move', 'total']),
  seconds: z.number().int().min(5).max(3600),
});
export type TimeControl = z.infer<typeof TimeControlSchema>;

/** Preset emotes available to players and spectators. */
export const EMOTES = ['gg', 'nice', 'oops', 'thinking', 'wow'] as const;
export const EmoteSchema = z.enum(EMOTES);
export type Emote = z.infer<typeof EmoteSchema>;

/** Why a match ended. */
export const MatchEndReasonSchema = z.enum([
  'completed',
  'resign',
  'draw',
  'timeout',
  'forfeit',
  'abandoned',
  'disconnect',
]);
export type MatchEndReason = z.infer<typeof MatchEndReasonSchema>;

/** Why the server rejected a move. */
export const MoveRejectionReasonSchema = z.enum([
  'NOT_A_PLAYER',
  'NOT_YOUR_TURN',
  'ILLEGAL_MOVE',
  'STALE_MOVE',
  'MATCH_OVER',
  'MALFORMED_MOVE',
]);
export type MoveRejectionReason = z.infer<typeof MoveRejectionReasonSchema>;

/** Error codes returned by the gateway. */
export const ServerErrorCodeSchema = z.enum([
  'INVALID_MESSAGE',
  'UNSUPPORTED_VERSION',
  'UNKNOWN_TYPE',
  'OVERSIZED',
  'RATE_LIMITED',
  'ABUSE',
  'AUTH_REQUIRED',
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'ALREADY_IN_ROOM',
  'NOT_IN_ROOM',
  'NOT_HOST',
  'NOT_READY',
  'MATCH_NOT_FOUND',
  'MATCH_OVER',
  'SPECTATORS_DISABLED',
  'SPECTATOR_LIMIT',
  'EMOTE_RATE_LIMITED',
  'QUEUE_ALREADY_JOINED',
  'QUEUE_NOT_JOINED',
  'INTERNAL_ERROR',
]);
export type ServerErrorCode = z.infer<typeof ServerErrorCodeSchema>;

/** Once-per-room coin flip policy used when a match starts. */
export const FirstPlayerSchema = z.enum(['host', 'guest', 'random']);

/** Configuration selected by the host when creating a room. */
export const RoomConfigSchema = z.object({
  timeControl: TimeControlSchema.nullable().optional(),
  allowSpectators: z.boolean().optional(),
  firstPlayer: FirstPlayerSchema.optional(),
});
export type RoomConfig = z.infer<typeof RoomConfigSchema>;

/** A player seat summary included in room snapshots. */
export const RoomPlayerSchema = z.object({
  playerId: z.string(),
  displayName: z.string(),
  seat: PlayerIndexSchema,
  ready: z.boolean(),
  connected: z.boolean(),
});
export type RoomPlayer = z.infer<typeof RoomPlayerSchema>;

/** A spectator summary included in room snapshots. */
export const RoomSpectatorSchema = z.object({
  playerId: z.string(),
  displayName: z.string(),
  connected: z.boolean(),
});
export type RoomSpectator = z.infer<typeof RoomSpectatorSchema>;

/** Public room snapshot broadcast by the lobby. */
export const RoomSummarySchema = z.object({
  code: z.string(),
  gameId: z.string(),
  visibility: RoomVisibilitySchema,
  status: RoomStatusSchema,
  hostId: z.string(),
  players: z.array(RoomPlayerSchema),
  maxPlayers: z.number().int().min(2).max(2),
  spectators: z.array(RoomSpectatorSchema),
  timeControl: TimeControlSchema.nullable(),
  allowSpectators: z.boolean(),
  matchId: z.string().nullable(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type RoomSummary = z.infer<typeof RoomSummarySchema>;

/** Server-synchronized clock snapshot. */
export const ClockStateSchema = z.object({
  mode: z.enum(['per-move', 'total']),
  seconds: z.number(),
  turnDeadline: z.number().nullable(),
  remainingMs: z.object({ 0: z.number(), 1: z.number() }),
});
export type ClockState = z.infer<typeof ClockStateSchema>;

/** Seat metadata attached to a match snapshot. */
export const MatchSeatSchema = z.object({
  playerId: z.string(),
  displayName: z.string(),
  seat: PlayerIndexSchema,
});
export type MatchSeat = z.infer<typeof MatchSeatSchema>;

/** Full authoritative match snapshot sent on start, move, resume, and end. */
export const MatchSnapshotSchema = z.object({
  code: z.string(),
  matchId: z.string(),
  gameId: z.string(),
  state: z.unknown(),
  ply: z.number().int().min(0),
  currentPlayer: PlayerIndexSchema,
  seats: z.array(MatchSeatSchema).length(2),
  result: GameResultSchema.nullable(),
  endReason: MatchEndReasonSchema.nullable(),
  clocks: ClockStateSchema.nullable(),
  startedAt: z.number(),
});
export type MatchSnapshot = z.infer<typeof MatchSnapshotSchema>;

const envelope = {
  v: z.literal(PROTOCOL_VERSION),
  reqId: RequestIdSchema.optional(),
};

/** Messages a client may send to the gateway. */
export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    ...envelope,
    type: z.literal('createRoom'),
    gameId: z.string().min(1).max(64),
    visibility: RoomVisibilitySchema.default('public'),
    config: RoomConfigSchema.optional(),
  }),
  z.object({ ...envelope, type: z.literal('joinRoom'), code: RoomCodeSchema }),
  z.object({ ...envelope, type: z.literal('leaveRoom'), code: RoomCodeSchema }),
  z.object({
    ...envelope,
    type: z.literal('setReady'),
    code: RoomCodeSchema,
    ready: z.boolean(),
  }),
  z.object({ ...envelope, type: z.literal('startMatch'), code: RoomCodeSchema }),
  z.object({
    ...envelope,
    type: z.literal('move'),
    code: RoomCodeSchema,
    move: z.unknown(),
    expectedPly: z.number().int().min(0).optional(),
  }),
  z.object({ ...envelope, type: z.literal('resign'), code: RoomCodeSchema }),
  z.object({ ...envelope, type: z.literal('offerDraw'), code: RoomCodeSchema }),
  z.object({
    ...envelope,
    type: z.literal('respondDraw'),
    code: RoomCodeSchema,
    accept: z.boolean(),
  }),
  z.object({ ...envelope, type: z.literal('rematch'), code: RoomCodeSchema }),
  z.object({
    ...envelope,
    type: z.literal('listRooms'),
    gameId: z.string().min(1).max(64).optional(),
  }),
  z.object({ ...envelope, type: z.literal('joinQueue'), gameId: z.string().min(1).max(64) }),
  z.object({ ...envelope, type: z.literal('cancelQueue') }),
  z.object({ ...envelope, type: z.literal('spectate'), code: RoomCodeSchema }),
  z.object({ ...envelope, type: z.literal('leaveSpectate'), code: RoomCodeSchema }),
  z.object({
    ...envelope,
    type: z.literal('emote'),
    code: RoomCodeSchema,
    emote: EmoteSchema,
  }),
  z.object({ ...envelope, type: z.literal('ping') }),
  z.object({ ...envelope, type: z.literal('resume'), code: RoomCodeSchema }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

/** Messages the gateway may send to a client. */
export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    ...envelope,
    type: z.literal('welcome'),
    playerId: z.string(),
    displayName: z.string(),
    token: z.string(),
    reconnect: z.boolean(),
  }),
  z.object({ ...envelope, type: z.literal('pong'), time: z.number() }),
  z.object({
    ...envelope,
    type: z.literal('error'),
    code: ServerErrorCodeSchema,
    message: z.string(),
  }),
  z.object({ ...envelope, type: z.literal('roomList'), rooms: z.array(RoomSummarySchema) }),
  z.object({
    ...envelope,
    type: z.literal('room'),
    room: RoomSummarySchema,
    you: z.object({ playerId: z.string(), seat: PlayerIndexSchema.nullable() }),
  }),
  z.object({
    ...envelope,
    type: z.literal('roomClosed'),
    code: z.string(),
    reason: z.string(),
  }),
  z.object({ ...envelope, type: z.literal('matchStart'), match: MatchSnapshotSchema }),
  z.object({
    ...envelope,
    type: z.literal('stateUpdate'),
    match: MatchSnapshotSchema,
    lastMove: z.unknown(),
  }),
  z.object({
    ...envelope,
    type: z.literal('moveRejected'),
    code: z.string(),
    matchId: z.string(),
    reason: MoveRejectionReasonSchema,
    ply: z.number().int().min(0),
  }),
  z.object({
    ...envelope,
    type: z.literal('matchEnd'),
    match: MatchSnapshotSchema,
  }),
  z.object({
    ...envelope,
    type: z.literal('presence'),
    code: z.string(),
    players: z.array(RoomPlayerSchema),
    spectators: z.array(RoomSpectatorSchema),
  }),
  z.object({
    ...envelope,
    type: z.literal('drawOffer'),
    code: z.string(),
    from: z.string(),
    expiresAt: z.number(),
  }),
  z.object({ ...envelope, type: z.literal('drawOfferExpired'), code: z.string() }),
  z.object({
    ...envelope,
    type: z.literal('queueJoined'),
    gameId: z.string(),
    position: z.number().int().min(1),
    fallbackAt: z.number(),
  }),
  z.object({ ...envelope, type: z.literal('queueLeft'), gameId: z.string() }),
  z.object({
    ...envelope,
    type: z.literal('queueMatched'),
    code: z.string(),
    gameId: z.string(),
  }),
  z.object({ ...envelope, type: z.literal('queueFallback'), gameId: z.string() }),
  z.object({
    ...envelope,
    type: z.literal('spectatorJoined'),
    code: z.string(),
    spectator: RoomSpectatorSchema,
  }),
  z.object({
    ...envelope,
    type: z.literal('spectatorLeft'),
    code: z.string(),
    playerId: z.string(),
  }),
  z.object({
    ...envelope,
    type: z.literal('emote'),
    code: z.string(),
    from: z.string(),
    emote: EmoteSchema,
  }),
  z.object({ ...envelope, type: z.literal('clock'), code: z.string(), clocks: ClockStateSchema }),
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;

/** Every supported client message type. */
export const CLIENT_MESSAGE_TYPES = ClientMessageSchema.options.map(
  (option) => option.shape.type.value,
);
/** Every supported server message type. */
export const SERVER_MESSAGE_TYPES = ServerMessageSchema.options.map(
  (option) => option.shape.type.value,
);

/** Issue raised while parsing a protocol payload. */
export interface ProtocolIssue {
  readonly path: string;
  readonly message: string;
}

/** Typed parser error. */
export interface ProtocolParseError {
  readonly code: ServerErrorCode;
  readonly message: string;
  readonly issues?: readonly ProtocolIssue[];
}

/** Result of parsing a protocol payload. */
export type ProtocolParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ProtocolParseError };

function toIssues(error: z.ZodError): readonly ProtocolIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : '(root)',
    message: issue.message,
  }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePayload<T>(
  schema: z.ZodType<T>,
  input: unknown,
  knownTypes: readonly string[],
  label: string,
): ProtocolParseResult<T> {
  try {
    if (typeof input === 'string') {
      if (input.length > MAX_MESSAGE_LENGTH) {
        return {
          ok: false,
          error: {
            code: 'OVERSIZED',
            message: `${label} exceeds the ${MAX_MESSAGE_LENGTH} character limit`,
          },
        };
      }
      try {
        input = JSON.parse(input) as unknown;
      } catch {
        return {
          ok: false,
          error: { code: 'INVALID_MESSAGE', message: `${label} must be valid JSON` },
        };
      }
    }

    if (!isRecord(input)) {
      return {
        ok: false,
        error: { code: 'INVALID_MESSAGE', message: `${label} must be a JSON object` },
      };
    }

    if (input['v'] !== PROTOCOL_VERSION) {
      return {
        ok: false,
        error: {
          code: 'UNSUPPORTED_VERSION',
          message: `${label} uses unsupported protocol version ${String(input['v'])}`,
        },
      };
    }

    const type = input['type'];
    if (typeof type !== 'string') {
      return {
        ok: false,
        error: { code: 'INVALID_MESSAGE', message: `${label} is missing a string type` },
      };
    }
    if (!knownTypes.includes(type)) {
      return {
        ok: false,
        error: {
          code: 'UNKNOWN_TYPE',
          message: `${label} has unknown type ${type}`,
          issues: [{ path: 'type', message: `Expected one of ${knownTypes.join(', ')}` }],
        },
      };
    }

    const result = schema.safeParse(input);
    if (!result.success) {
      return {
        ok: false,
        error: {
          code: 'INVALID_MESSAGE',
          message: `${label} failed validation`,
          issues: toIssues(result.error),
        },
      };
    }
    return { ok: true, value: result.data };
  } catch (error) {
    return {
      ok: false,
      error: {
        code: 'INVALID_MESSAGE',
        message: `${label} could not be parsed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      },
    };
  }
}

/** Parses a client message without throwing on malformed input. */
export function parseClientMessage(input: unknown): ProtocolParseResult<ClientMessage> {
  return parsePayload(ClientMessageSchema, input, CLIENT_MESSAGE_TYPES, 'Client message');
}

/** Parses a server message without throwing on malformed input. */
export function parseServerMessage(input: unknown): ProtocolParseResult<ServerMessage> {
  return parsePayload(ServerMessageSchema, input, SERVER_MESSAGE_TYPES, 'Server message');
}

/** Returns the current protocol version. */
export function getProtocolVersion(): number {
  return PROTOCOL_VERSION;
}
