import { render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { CatalogGame } from '../../games/catalog.js';
import { createI18nInstance, createMemoryLocalePersistence } from '../../i18n/index.js';
import { GameCatalog } from './GameCatalog.js';

const games: readonly CatalogGame[] = [
  {
    id: 'tic-tac-toe',
    name: 'Tic-Tac-Toe',
    description: 'Own a line on a 3×3 grid.',
    minPlayers: 2,
    maxPlayers: 2,
  },
  {
    id: 'connect-four',
    name: 'Connect Four',
    description: 'Connect four discs on a 7×6 grid.',
    minPlayers: 2,
    maxPlayers: 2,
  },
];

function gameAt(index: number): CatalogGame {
  const game = games[index];
  if (!game) {
    throw new Error(`Missing fixture game ${index}`);
  }
  return game;
}

function renderCatalog(catalogGames: readonly CatalogGame[]) {
  const { instance } = createI18nInstance({
    persistence: createMemoryLocalePersistence('en'),
  });

  return render(
    <I18nextProvider i18n={instance}>
      <MemoryRouter>
        <GameCatalog games={catalogGames} />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe('GameCatalog', () => {
  it('renders one accessible card per registered game', () => {
    renderCatalog(games);

    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByRole('article', { name: 'Tic-Tac-Toe' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Connect Four' })).toBeInTheDocument();
  });

  it('shows name, description, player count, and a decorative thumbnail', () => {
    renderCatalog(games);
    const card = screen.getByRole('article', { name: 'Tic-Tac-Toe' });

    expect(
      within(card).getByRole('heading', { level: 2, name: 'Tic-Tac-Toe' }),
    ).toBeInTheDocument();
    expect(within(card).getByText('Own a line on a 3×3 grid.')).toBeInTheDocument();
    expect(within(card).getByText('2 players')).toBeInTheDocument();
    expect(within(card).getByText('TT')).toHaveAttribute('aria-hidden', 'true');
  });

  it('links to local, AI, and online play', () => {
    renderCatalog(games);
    const card = screen.getByRole('article', { name: 'Tic-Tac-Toe' });

    expect(within(card).getByRole('link', { name: 'Play locally' })).toHaveAttribute(
      'href',
      '/games/tic-tac-toe/local',
    );
    expect(within(card).getByRole('link', { name: 'Tic-Tac-Toe' })).toHaveAttribute(
      'href',
      '/games/tic-tac-toe/local',
    );
    expect(within(card).getByRole('link', { name: 'Play vs AI' })).toHaveAttribute(
      'href',
      '/games/tic-tac-toe/ai',
    );
    expect(within(card).getByRole('link', { name: 'Play online' })).toHaveAttribute(
      'href',
      '/games/tic-tac-toe/online',
    );
  });

  it('adds a card automatically when a new game is supplied', () => {
    renderCatalog([
      ...games,
      {
        id: 'reversi',
        name: 'Reversi',
        description: 'Flip discs to claim the board.',
        minPlayers: 2,
        maxPlayers: 2,
      },
    ]);

    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByRole('article', { name: 'Reversi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reversi' })).toHaveAttribute(
      'href',
      '/games/reversi/local',
    );
  });

  it('formats singular players and player ranges', () => {
    renderCatalog([
      { ...gameAt(0), id: 'solo', name: 'Solo', minPlayers: 1, maxPlayers: 1 },
      { ...gameAt(0), id: 'party', name: 'Party', minPlayers: 2, maxPlayers: 4 },
    ]);

    expect(screen.getByText('1 player')).toBeInTheDocument();
    expect(screen.getByText('2–4 players')).toBeInTheDocument();
  });

  it('uses a responsive card grid and keyboard-focusable links', () => {
    renderCatalog(games);
    const grid = screen.getAllByRole('article')[0]?.parentElement;

    expect(grid).toHaveClass('catalog-grid');

    const playLink = screen.getAllByRole('link', { name: 'Play locally' })[0];
    playLink?.focus();
    expect(document.activeElement).toBe(playLink);
  });

  it('renders a designed empty state when no games are registered', () => {
    renderCatalog([]);

    expect(screen.queryAllByRole('article')).toHaveLength(0);
    expect(
      screen.getByText('No games are registered yet. Add a game module to fill the Arena.'),
    ).toBeInTheDocument();
  });
});
