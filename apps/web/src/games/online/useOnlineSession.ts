import {
  PROTOCOL_VERSION,
  type ClientMessage,
  type MatchSnapshot,
  type MoveRejectionReason,
  type PlayerIndex,
  type RoomConfig,
  type RoomSummary,
  type RoomVisibility,
  type ServerMessage,
} from '@game-board-arena/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createBrowserTransport,
  getOnlineWebSocketUrl,
  storeOnlineToken,
  type OnlineTransport,
  type TransportStatus,
} from './transport.js';

export interface OnlineIdentity {
  readonly playerId: string;
  readonly displayName: string;
}

export interface OnlineQueueState {
  readonly gameId: string;
  readonly position: number;
  readonly fallbackAt: number;
}

export interface OnlineDrawOffer {
  readonly from: string;
  readonly expiresAt: number;
}

export interface OnlineSession {
  readonly status: TransportStatus;
  readonly identity: OnlineIdentity | null;
  readonly rooms: readonly RoomSummary[];
  readonly roomsLoaded: boolean;
  readonly room: RoomSummary | null;
  readonly seat: PlayerIndex | null;
  readonly match: MatchSnapshot | null;
  readonly lastMove: unknown;
  readonly error: string | null;
  readonly rejection: MoveRejectionReason | null;
  readonly pendingPly: number | null;
  readonly queue: OnlineQueueState | null;
  readonly queueFallback: boolean;
  readonly matchedCode: string | null;
  readonly drawOffer: OnlineDrawOffer | null;
  createRoom(visibility?: RoomVisibility, config?: RoomConfig): void;
  joinRoom(code: string): void;
  leaveRoom(): void;
  setReady(ready: boolean): void;
  startMatch(): void;
  move(move: unknown): void;
  listRooms(): void;
  quickMatch(): void;
  cancelQueue(): void;
  resign(): void;
  offerDraw(): void;
  respondDraw(accept: boolean): void;
  rematch(): void;
  resume(code: string): void;
  retry(): void;
  clearError(): void;
}

export interface UseOnlineSessionOptions {
  readonly gameId?: string;
  readonly initialCode?: string;
  readonly transportFactory?: () => OnlineTransport;
}

interface SessionState {
  status: TransportStatus;
  identity: OnlineIdentity | null;
  rooms: readonly RoomSummary[];
  roomsLoaded: boolean;
  room: RoomSummary | null;
  seat: PlayerIndex | null;
  match: MatchSnapshot | null;
  lastMove: unknown;
  error: string | null;
  rejection: MoveRejectionReason | null;
  pendingPly: number | null;
  queue: OnlineQueueState | null;
  queueFallback: boolean;
  matchedCode: string | null;
  drawOffer: OnlineDrawOffer | null;
}

const defaultTransportFactory = (): OnlineTransport =>
  createBrowserTransport({ url: getOnlineWebSocketUrl() });

const INITIAL_STATE: SessionState = {
  status: 'connecting',
  identity: null,
  rooms: [],
  roomsLoaded: false,
  room: null,
  seat: null,
  match: null,
  lastMove: null,
  error: null,
  rejection: null,
  pendingPly: null,
  queue: null,
  queueFallback: false,
  matchedCode: null,
  drawOffer: null,
};

function presenceUpdate(room: RoomSummary, message: Extract<ServerMessage, { type: 'presence' }>) {
  return {
    ...room,
    players: message.players,
    spectators: message.spectators,
    updatedAt: Date.now(),
  };
}

function reduceMessage(state: SessionState, message: ServerMessage): SessionState {
  switch (message.type) {
    case 'welcome':
      storeOnlineToken(message.token);
      return {
        ...state,
        identity: { playerId: message.playerId, displayName: message.displayName },
        error: null,
      };
    case 'roomList':
      return { ...state, rooms: message.rooms, roomsLoaded: true };
    case 'room':
      return { ...state, room: message.room, seat: message.you.seat, error: null };
    case 'roomClosed':
      return { ...state, room: null, seat: null, match: null, lastMove: null };
    case 'presence':
      return state.room && state.room.code === message.code
        ? { ...state, room: presenceUpdate(state.room, message) }
        : state;
    case 'matchStart':
      return {
        ...state,
        match: message.match,
        lastMove: null,
        pendingPly: null,
        rejection: null,
        drawOffer: null,
        error: null,
      };
    case 'stateUpdate':
      return {
        ...state,
        match: message.match,
        lastMove: message.lastMove,
        pendingPly: null,
        rejection: null,
      };
    case 'matchEnd':
      return { ...state, match: message.match, pendingPly: null, drawOffer: null };
    case 'moveRejected':
      return { ...state, rejection: message.reason, pendingPly: null };
    case 'drawOffer':
      return {
        ...state,
        drawOffer: { from: message.from, expiresAt: message.expiresAt },
      };
    case 'drawOfferExpired':
      return { ...state, drawOffer: null };
    case 'queueJoined':
      return {
        ...state,
        queue: {
          gameId: message.gameId,
          position: message.position,
          fallbackAt: message.fallbackAt,
        },
        queueFallback: false,
        error: null,
      };
    case 'queueLeft':
      return { ...state, queue: null };
    case 'queueMatched':
      return {
        ...state,
        queue: null,
        matchedCode: message.code,
      };
    case 'queueFallback':
      return { ...state, queue: null, queueFallback: true };
    case 'error':
      return { ...state, error: message.message, pendingPly: null };
    default:
      return state;
  }
}

/**
 * React binding for one online session.
 *
 * The hook owns the transport and reduces every server message into UI state.
 * It contains no game-specific rules: the generic renderer consumes the match
 * snapshot exactly like local and AI matches.
 */
export function useOnlineSession(options: UseOnlineSessionOptions = {}): OnlineSession {
  const { gameId, initialCode } = options;
  const transportFactory = options.transportFactory ?? defaultTransportFactory;
  const transportFactoryRef = useRef(transportFactory);
  transportFactoryRef.current = transportFactory;
  const [state, setState] = useState<SessionState>(INITIAL_STATE);
  const [connectionKey, setConnectionKey] = useState(0);
  const transportRef = useRef<OnlineTransport | null>(null);

  useEffect(() => {
    const transport = transportFactoryRef.current();
    transportRef.current = transport;
    setState((current) => ({ ...current, status: transport.status }));

    const offMessage = transport.onMessage((message) => {
      if (message.type === 'welcome' && initialCode) {
        transport.send({
          v: PROTOCOL_VERSION,
          type: 'resume',
          code: initialCode,
        });
      }
      setState((current) => reduceMessage(current, message));
    });
    const offOpen = transport.onOpen(() => {
      transport.send({ v: PROTOCOL_VERSION, type: 'listRooms', ...(gameId ? { gameId } : {}) });
      setState((current) => ({ ...current, status: 'open', roomsLoaded: false }));
    });
    const offClose = transport.onClose(() => {
      setState((current) => ({
        ...current,
        status: 'closed',
        pendingPly: null,
        queue: null,
      }));
    });

    return () => {
      offMessage();
      offOpen();
      offClose();
      transport.close();
      if (transportRef.current === transport) {
        transportRef.current = null;
      }
    };
  }, [connectionKey, gameId, initialCode]);

  const send = useCallback((message: ClientMessage) => {
    transportRef.current?.send(message);
  }, []);

  const createRoom = useCallback(
    (visibility: RoomVisibility = 'public', config?: RoomConfig) => {
      if (!gameId) {
        return;
      }
      send({
        v: PROTOCOL_VERSION,
        type: 'createRoom',
        gameId,
        visibility,
        ...(config ? { config } : {}),
      });
    },
    [gameId, send],
  );

  const joinRoom = useCallback(
    (code: string) => {
      send({ v: PROTOCOL_VERSION, type: 'joinRoom', code });
    },
    [send],
  );

  const leaveRoom = useCallback(() => {
    if (state.room) {
      send({ v: PROTOCOL_VERSION, type: 'leaveRoom', code: state.room.code });
    }
  }, [send, state.room]);

  const setReady = useCallback(
    (ready: boolean) => {
      if (state.room) {
        send({ v: PROTOCOL_VERSION, type: 'setReady', code: state.room.code, ready });
      }
    },
    [send, state.room],
  );

  const startMatch = useCallback(() => {
    if (state.room) {
      send({ v: PROTOCOL_VERSION, type: 'startMatch', code: state.room.code });
    }
  }, [send, state.room]);

  const move = useCallback(
    (candidate: unknown) => {
      if (!state.match) {
        return;
      }
      setState((current) => ({ ...current, pendingPly: current.match?.ply ?? null }));
      send({
        v: PROTOCOL_VERSION,
        type: 'move',
        code: state.match.code,
        move: candidate,
        expectedPly: state.match.ply,
      });
    },
    [send, state.match],
  );

  const listRooms = useCallback(() => {
    send({ v: PROTOCOL_VERSION, type: 'listRooms', ...(gameId ? { gameId } : {}) });
  }, [gameId, send]);

  const quickMatch = useCallback(() => {
    if (gameId) {
      send({ v: PROTOCOL_VERSION, type: 'joinQueue', gameId });
    }
  }, [gameId, send]);

  const cancelQueue = useCallback(() => {
    send({ v: PROTOCOL_VERSION, type: 'cancelQueue' });
  }, [send]);

  const resign = useCallback(() => {
    if (state.room) {
      send({ v: PROTOCOL_VERSION, type: 'resign', code: state.room.code });
    }
  }, [send, state.room]);

  const offerDraw = useCallback(() => {
    if (state.room) {
      send({ v: PROTOCOL_VERSION, type: 'offerDraw', code: state.room.code });
    }
  }, [send, state.room]);

  const respondDraw = useCallback(
    (accept: boolean) => {
      if (state.room) {
        send({ v: PROTOCOL_VERSION, type: 'respondDraw', code: state.room.code, accept });
      }
    },
    [send, state.room],
  );

  const rematch = useCallback(() => {
    if (state.room) {
      send({ v: PROTOCOL_VERSION, type: 'rematch', code: state.room.code });
    }
  }, [send, state.room]);

  const resume = useCallback(
    (code: string) => {
      send({ v: PROTOCOL_VERSION, type: 'resume', code });
    },
    [send],
  );

  return {
    ...state,
    createRoom,
    joinRoom,
    leaveRoom,
    setReady,
    startMatch,
    move,
    listRooms,
    quickMatch,
    cancelQueue,
    resign,
    offerDraw,
    respondDraw,
    rematch,
    resume,
    retry: () => setConnectionKey((key) => key + 1),
    clearError: () => setState((current) => ({ ...current, error: null })),
  };
}
