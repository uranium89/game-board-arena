import { fireEvent, render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { RoomSummary } from '@game-board-arena/protocol';
import type { CatalogGame } from '../games/catalog.js';
import { createI18nInstance, createMemoryLocalePersistence } from '../i18n/index.js';
import type { OnlineSession } from '../games/online/useOnlineSession.js';
import { OnlineLobbyView } from './OnlineLobbyPage.js';

const game: CatalogGame = {
  id: 'tic-tac-toe',
  name: 'Tic-Tac-Toe',
  description: 'Own a line on a 3×3 grid.',
  minPlayers: 2,
  maxPlayers: 2,
};

function roomSummary(overrides: Partial<RoomSummary> = {}): RoomSummary {
  return {
    code: 'ABC123',
    gameId: 'tic-tac-toe',
    visibility: 'public',
    status: 'waiting',
    hostId: 'me',
    players: [
      {
        playerId: 'me',
        displayName: 'Host One',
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
    ...overrides,
  };
}

function createSession(overrides: Partial<OnlineSession> = {}): OnlineSession {
  return {
    status: 'open',
    identity: { playerId: 'me', displayName: 'Host One' },
    rooms: [],
    roomsLoaded: true,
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
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    leaveRoom: vi.fn(),
    setReady: vi.fn(),
    startMatch: vi.fn(),
    move: vi.fn(),
    listRooms: vi.fn(),
    quickMatch: vi.fn(),
    cancelQueue: vi.fn(),
    resign: vi.fn(),
    offerDraw: vi.fn(),
    respondDraw: vi.fn(),
    rematch: vi.fn(),
    resume: vi.fn(),
    retry: vi.fn(),
    clearError: vi.fn(),
    ...overrides,
  };
}

function renderLobby(session: OnlineSession) {
  const { instance } = createI18nInstance({
    persistence: createMemoryLocalePersistence('en'),
  });
  return render(
    <I18nextProvider i18n={instance}>
      <MemoryRouter>
        <OnlineLobbyView game={game} session={session} />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe('OnlineLobbyView', () => {
  it('renders the connecting state and disables room creation', () => {
    renderLobby(createSession({ status: 'connecting', roomsLoaded: false }));

    expect(screen.getByText('Connecting to the arena…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create room' })).toBeDisabled();
  });

  it('renders the connected, empty, and error states', () => {
    renderLobby(createSession({ rooms: [], roomsLoaded: true, error: 'Gateway unavailable' }));

    expect(screen.getByText('Connected as Host One.')).toBeInTheDocument();
    expect(screen.getByText('No public rooms yet. Create one!')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Gateway unavailable');
  });

  it('renders loading public rooms while the first list response is pending', () => {
    renderLobby(createSession({ roomsLoaded: false, status: 'open' }));
    expect(screen.getByText('Loading public rooms…')).toBeInTheDocument();
  });

  it('creates a private room with a clock', () => {
    const session = createSession();
    renderLobby(session);

    fireEvent.click(screen.getByRole('radio', { name: 'Private' }));
    fireEvent.change(screen.getByLabelText('Clock'), { target: { value: 'total' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create room' }));

    expect(session.createRoom).toHaveBeenCalledWith('private', {
      timeControl: { mode: 'total', seconds: 300 },
    });
  });

  it('joins by code and from the public room list', () => {
    const session = createSession({
      rooms: [
        roomSummary({
          hostId: 'other',
          players: [
            {
              playerId: 'other',
              displayName: 'Other Host',
              seat: 0,
              ready: false,
              connected: true,
            },
          ],
        }),
      ],
    });
    renderLobby(session);

    const codeInput = screen.getByLabelText('Room code');
    fireEvent.change(codeInput, { target: { value: 'xyz789' } });
    const joinForm = codeInput.closest('form');
    if (!joinForm) {
      throw new Error('Expected the join form');
    }
    fireEvent.click(within(joinForm).getByRole('button', { name: 'Join room' }));
    expect(session.joinRoom).toHaveBeenCalledWith('XYZ789');

    const roomCard = screen.getByText('ABC123').closest('li');
    if (!roomCard) {
      throw new Error('Expected a public room card');
    }
    fireEvent.click(within(roomCard).getByRole('button', { name: 'Join room' }));
    expect(session.joinRoom).toHaveBeenCalledWith('ABC123');
  });

  it('shows a ready room, invite link, and the host start control', () => {
    const session = createSession({
      room: roomSummary({
        status: 'ready',
        players: [
          { playerId: 'me', displayName: 'Host One', seat: 0, ready: true, connected: true },
          { playerId: 'other', displayName: 'Guest', seat: 1, ready: true, connected: true },
        ],
      }),
      seat: 0,
    });
    renderLobby(session);

    expect(screen.getByRole('heading', { name: 'Room ABC123' })).toBeInTheDocument();
    expect(screen.getByDisplayValue(/\/games\/tic-tac-toe\/online\/ABC123/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start match' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Not ready' }));
    expect(session.setReady).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByRole('button', { name: 'Start match' }));
    expect(session.startMatch).toHaveBeenCalled();
  });

  it('shows quick-match queue, cancel, and AI fallback states', () => {
    const queued = createSession({
      queue: { gameId: 'tic-tac-toe', position: 2, fallbackAt: 2_000 },
    });
    const { unmount } = renderLobby(queued);
    expect(screen.getByText('In queue · position 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(queued.cancelQueue).toHaveBeenCalled();
    unmount();

    const fallback = createSession({ queueFallback: true });
    renderLobby(fallback);
    expect(screen.getByText(/No opponent found yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play vs AI' })).toHaveAttribute(
      'href',
      '/games/tic-tac-toe/ai',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Quick match' }));
    expect(fallback.quickMatch).toHaveBeenCalled();
  });

  it('starts quick match from the idle panel', () => {
    const session = createSession();
    renderLobby(session);
    fireEvent.click(screen.getByRole('button', { name: 'Quick match' }));
    expect(session.quickMatch).toHaveBeenCalled();
  });

  it('shows the open-match link and leave control while playing', () => {
    const session = createSession({
      room: roomSummary({
        status: 'playing',
        matchId: 'match-1',
        players: [
          { playerId: 'me', displayName: 'Host One', seat: 0, ready: false, connected: true },
          { playerId: 'other', displayName: 'Guest', seat: 1, ready: false, connected: true },
        ],
      }),
    });
    renderLobby(session);

    expect(screen.getByRole('link', { name: 'Open match' })).toHaveAttribute(
      'href',
      '/games/tic-tac-toe/online/ABC123',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Leave room' }));
    expect(session.leaveRoom).toHaveBeenCalled();
  });
});
