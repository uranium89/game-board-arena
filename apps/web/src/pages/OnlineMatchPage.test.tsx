import { fireEvent, render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { MatchSnapshot, RoomSummary } from '@game-board-arena/protocol';
import { toCatalogGame } from '../games/catalog.js';
import { ticTacToeModule } from '@game-board-arena/game-engine';
import { createI18nInstance, createMemoryLocalePersistence } from '../i18n/index.js';
import type { OnlineSession } from '../games/online/useOnlineSession.js';
import { getGameRenderer, type GameRenderer } from '../games/renderers/index.js';
import { OnlineMatchView } from './OnlineMatchPage.js';

function requireTicTacToeRenderer(): GameRenderer {
  const found = getGameRenderer('tic-tac-toe');
  if (!found) {
    throw new Error('Expected the tic-tac-toe renderer');
  }
  return found;
}

const renderer = requireTicTacToeRenderer();

const room: RoomSummary = {
  code: 'ABC123',
  gameId: 'tic-tac-toe',
  visibility: 'public',
  status: 'playing',
  hostId: 'player-1',
  players: [
    { playerId: 'player-1', displayName: 'Player One', seat: 0, ready: false, connected: true },
    { playerId: 'player-2', displayName: 'Player Two', seat: 1, ready: false, connected: true },
  ],
  maxPlayers: 2,
  spectators: [],
  timeControl: null,
  allowSpectators: true,
  matchId: 'match-1',
  createdAt: 1,
  updatedAt: 1,
};

const match: MatchSnapshot = {
  code: 'ABC123',
  matchId: 'match-1',
  gameId: 'tic-tac-toe',
  state: { board: Array(9).fill(null), currentPlayer: 0 },
  ply: 0,
  currentPlayer: 0,
  seats: [
    { playerId: 'player-1', displayName: 'Player One', seat: 0 },
    { playerId: 'player-2', displayName: 'Player Two', seat: 1 },
  ],
  result: null,
  endReason: null,
  clocks: null,
  startedAt: 1,
};

function createSession(overrides: Partial<OnlineSession> = {}): OnlineSession {
  return {
    status: 'open',
    identity: { playerId: 'player-1', displayName: 'Player One' },
    rooms: [],
    roomsLoaded: true,
    room,
    seat: 0,
    match,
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

function renderMatch(session: OnlineSession) {
  const { instance } = createI18nInstance({
    persistence: createMemoryLocalePersistence('en'),
  });
  return render(
    <I18nextProvider i18n={instance}>
      <MemoryRouter>
        <OnlineMatchView
          game={toCatalogGame(ticTacToeModule)}
          module={ticTacToeModule}
          renderer={renderer}
          session={session}
        />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe('OnlineMatchView', () => {
  it('shows a waiting state until the match snapshot arrives', () => {
    renderMatch(createSession({ match: null, room: { ...room, status: 'waiting' } }));

    expect(screen.getByText('Waiting for the match to start…')).toBeInTheDocument();
    expect(screen.getByText('ABC123')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to lobby' })).toHaveAttribute(
      'href',
      '/games/tic-tac-toe/online',
    );
  });

  it('reuses the generic game renderer and sends a move on the player turn', () => {
    const session = createSession();
    renderMatch(session);

    const grid = screen.getByRole('grid', { name: 'Tic-Tac-Toe board' });
    expect(grid).toBeInTheDocument();
    expect(screen.getAllByText('Your turn').length).toBeGreaterThan(0);

    fireEvent.click(within(grid).getByRole('button', { name: /Row 1, column 1/ }));
    expect(session.move).toHaveBeenCalledWith({ cell: 0 });
  });

  it('disables the board when it is not the player turn', () => {
    renderMatch(createSession({ match: { ...match, currentPlayer: 1 } }));

    expect(screen.getAllByText("Player Two's turn").length).toBeGreaterThan(0);
    const grid = screen.getByRole('grid', { name: 'Tic-Tac-Toe board' });
    expect(within(grid).getByRole('button', { name: /Row 1, column 1/ })).toBeDisabled();
  });

  it('shows rejection, connection, and disconnected-opponent states', () => {
    const session = createSession({
      status: 'closed',
      rejection: 'ILLEGAL_MOVE',
      room: {
        ...room,
        players: [
          room.players[0] as RoomSummary['players'][number],
          { ...(room.players[1] as RoomSummary['players'][number]), connected: false },
        ],
      },
    });
    renderMatch(session);

    expect(screen.getByText('Connection lost. Reconnecting…')).toBeInTheDocument();
    expect(screen.getAllByText('That move is not allowed.').length).toBeGreaterThan(0);
    expect(screen.getByText(/Player Two disconnected/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
    expect(session.retry).toHaveBeenCalled();
  });

  it('shows the result dialog and requests a rematch', () => {
    const session = createSession({
      match: {
        ...match,
        result: { kind: 'win', winner: 0 },
        endReason: 'completed',
        currentPlayer: 1,
      },
    });
    renderMatch(session);

    const dialog = screen.getByRole('dialog', { name: 'Match result' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('Player One wins!')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rematch' }));
    expect(session.rematch).toHaveBeenCalled();
  });
});
