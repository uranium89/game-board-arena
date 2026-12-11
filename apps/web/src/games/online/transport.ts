import {
  PROTOCOL_VERSION,
  parseServerMessage,
  type ClientMessage,
  type ServerMessage,
} from '@game-board-arena/protocol';

export const ONLINE_TOKEN_STORAGE_KEY = 'gba.online.token';

export type TransportStatus = 'connecting' | 'open' | 'closed';

/** Thin, testable abstraction over a WebSocket connection. */
export interface OnlineTransport {
  readonly status: TransportStatus;
  send(message: ClientMessage): void;
  close(): void;
  onMessage(listener: (message: ServerMessage) => void): () => void;
  onOpen(listener: () => void): () => void;
  onClose(listener: () => void): () => void;
}

export interface BrowserTransportOptions {
  readonly url?: string;
  readonly WebSocketImpl?: typeof WebSocket;
  readonly storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export function readStoredOnlineToken(
  storage: Pick<Storage, 'getItem'> | null = typeof window === 'undefined'
    ? null
    : window.localStorage,
): string | null {
  try {
    return storage?.getItem(ONLINE_TOKEN_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

export function storeOnlineToken(
  token: string,
  storage: Pick<Storage, 'setItem'> | null = typeof window === 'undefined'
    ? null
    : window.localStorage,
): void {
  try {
    storage?.setItem(ONLINE_TOKEN_STORAGE_KEY, token);
  } catch {
    // Storage can be disabled in privacy modes; identity still works per tab.
  }
}

export function clearStoredOnlineToken(
  storage: Pick<Storage, 'setItem'> | null = typeof window === 'undefined'
    ? null
    : window.localStorage,
): void {
  try {
    storage?.setItem(ONLINE_TOKEN_STORAGE_KEY, '');
  } catch {
    // Ignore storage failures.
  }
}

/** Resolves the gateway URL from the current origin or `VITE_WS_URL`. */
export function getOnlineWebSocketUrl(): string {
  const configured = import.meta.env.VITE_WS_URL;
  if (typeof configured === 'string' && configured.length > 0) {
    return configured;
  }
  if (typeof window === 'undefined') {
    return 'ws://localhost:3001/ws';
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

function urlWithToken(baseUrl: string, token: string | null): string {
  if (!token) {
    return baseUrl;
  }
  try {
    const url = new URL(baseUrl);
    url.searchParams.set('token', token);
    return url.toString();
  } catch {
    return baseUrl;
  }
}

/** Creates a browser WebSocket transport with queued sends and token resume. */
export function createBrowserTransport(options: BrowserTransportOptions = {}): OnlineTransport {
  const Impl = options.WebSocketImpl ?? WebSocket;
  const storage =
    options.storage === undefined
      ? typeof window === 'undefined'
        ? null
        : window.localStorage
      : options.storage;
  const url = urlWithToken(options.url ?? getOnlineWebSocketUrl(), readStoredOnlineToken(storage));

  const socket = new Impl(url);
  const messageListeners = new Set<(message: ServerMessage) => void>();
  const openListeners = new Set<() => void>();
  const closeListeners = new Set<() => void>();
  const queue: string[] = [];
  let status: TransportStatus = 'connecting';

  socket.addEventListener('open', () => {
    status = 'open';
    for (const raw of queue.splice(0)) {
      socket.send(raw);
    }
    for (const listener of openListeners) {
      listener();
    }
  });

  socket.addEventListener('message', (event) => {
    if (typeof event.data !== 'string') {
      return;
    }
    const parsed = parseServerMessage(event.data);
    if (!parsed.ok) {
      return;
    }
    for (const listener of messageListeners) {
      listener(parsed.value);
    }
  });

  socket.addEventListener('close', () => {
    status = 'closed';
    for (const listener of closeListeners) {
      listener();
    }
  });

  return {
    get status() {
      return status;
    },
    send(message) {
      const raw = JSON.stringify({ ...message, v: PROTOCOL_VERSION });
      if (status === 'open') {
        socket.send(raw);
      } else if (status === 'connecting') {
        queue.push(raw);
      }
    },
    close() {
      status = 'closed';
      try {
        socket.close();
      } catch {
        // Ignore sockets that are already closing.
      }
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
}
