import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../App.js';
import { createI18nInstance, createMemoryLocalePersistence } from '../i18n/index.js';

function renderAt(route: string) {
  const { instance } = createI18nInstance({
    persistence: createMemoryLocalePersistence('en'),
  });

  return render(
    <MemoryRouter initialEntries={[route]}>
      <App i18n={instance} />
    </MemoryRouter>,
  );
}

function boardButton(index: number): HTMLButtonElement {
  const button = screen.getAllByRole<HTMLButtonElement>('button')[index];
  if (!button) {
    throw new Error(`Missing board button ${index}`);
  }
  return button;
}

function clickCell(index: number): void {
  fireEvent.click(boardButton(index));
}

describe('LocalMatchPage: Tic-Tac-Toe', () => {
  it('renders the local match with a turn indicator and accessible board', () => {
    renderAt('/games/tic-tac-toe/local');

    expect(screen.getByRole('heading', { level: 1, name: 'Tic-Tac-Toe' })).toBeInTheDocument();
    expect(screen.getByText('Local match')).toBeInTheDocument();
    expect(screen.getByText("Player one's turn")).toBeInTheDocument();
    expect(screen.getByRole('grid', { name: 'Tic-Tac-Toe board' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(9);
  });

  it('plays moves and announces the next turn politely', () => {
    renderAt('/games/tic-tac-toe/local');

    clickCell(0);

    expect(screen.getByRole('status')).toHaveTextContent("Player one moved. Player two's turn.");
    expect(screen.getByText("Player two's turn")).toBeInTheDocument();
    expect(boardButton(0).getAttribute('aria-label')).toContain('X');
    expect(boardButton(0).getAttribute('aria-label')).toContain('last move');
  });

  it('ignores illegal clicks and announces them politely', () => {
    renderAt('/games/tic-tac-toe/local');
    clickCell(0);

    clickCell(0);

    expect(screen.getByRole('status')).toHaveTextContent('That move is not allowed.');
    expect(screen.getByText("Player two's turn")).toBeInTheDocument();
  });

  it('supports keyboard move activation with Enter', () => {
    renderAt('/games/tic-tac-toe/local');
    boardButton(4).focus();
    fireEvent.keyDown(boardButton(4), { key: 'Enter' });

    expect(screen.getByText("Player two's turn")).toBeInTheDocument();
  });

  it('shows an accessible result dialog with Rematch and Back', () => {
    renderAt('/games/tic-tac-toe/local');
    clickCell(0);
    clickCell(3);
    clickCell(1);
    clickCell(4);
    clickCell(2);

    const dialog = screen.getByRole('dialog', { name: 'Match result' });
    expect(within(dialog).getByText('Player one wins!')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Player one wins!');
    expect(within(dialog).getByRole('link', { name: 'Back to Arena' })).toHaveAttribute(
      'href',
      '/',
    );

    const rematch = within(dialog).getByRole('button', { name: 'Rematch' });
    expect(rematch).toHaveFocus();

    fireEvent.click(rematch);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText("Player one's turn")).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(9);
    expect(boardButton(0).getAttribute('aria-label')).toContain('empty');
  });
});

describe('LocalMatchPage: Connect Four', () => {
  it('renders a 7x6 board and drops discs into columns', () => {
    renderAt('/games/connect-four/local');

    expect(screen.getByRole('heading', { level: 1, name: 'Connect Four' })).toBeInTheDocument();
    expect(screen.getByRole('grid', { name: 'Connect Four board' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(42);

    clickCell(0);

    expect(screen.getByRole('status')).toHaveTextContent("Player one moved. Player two's turn.");
    expect(screen.getByText("Player two's turn")).toBeInTheDocument();
    expect(screen.getByText('•')).toBeInTheDocument();
  });

  it('ignores clicks on a full column with a polite announcement', () => {
    renderAt('/games/connect-four/local');
    for (let move = 0; move < 6; move += 1) {
      clickCell(0);
    }

    clickCell(0);

    expect(screen.getByRole('status')).toHaveTextContent('That move is not allowed.');
  });

  it('detects a vertical win and offers a rematch', () => {
    renderAt('/games/connect-four/local');
    for (const index of [0, 1, 0, 1, 0, 1, 0]) {
      clickCell(index);
    }

    const dialog = screen.getByRole('dialog', { name: 'Match result' });
    expect(within(dialog).getByText('Player one wins!')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Rematch' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText("Player one's turn")).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(42);
  });
});

describe('LocalMatchPage: unknown games', () => {
  it('renders the not-found page for an unregistered game', () => {
    renderAt('/games/does-not-exist/local');

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
