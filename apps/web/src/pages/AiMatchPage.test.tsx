import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.js';
import { createI18nInstance, createMemoryLocalePersistence } from '../i18n/index.js';

const bot = vi.hoisted(() => {
  const state: {
    queue: unknown[];
    pending: Promise<unknown> | null;
    calls: number;
  } = { queue: [], pending: null, calls: 0 };

  return {
    state,
    requestMove: () => {
      state.calls += 1;
      if (state.pending) {
        return state.pending;
      }
      return Promise.resolve(state.queue.shift());
    },
    cancel: () => undefined,
  };
});

vi.mock('../games/ai/useBot.js', () => ({
  useBot: () => ({
    requestMove: bot.requestMove,
    cancel: bot.cancel,
    isThinking: false,
  }),
}));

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

function boardButtons(): HTMLButtonElement[] {
  return within(screen.getByRole('grid')).getAllByRole<HTMLButtonElement>('button');
}

function boardButton(index: number): HTMLButtonElement {
  const button = boardButtons()[index];
  if (!button) {
    throw new Error(`Missing board button ${index}`);
  }
  return button;
}

function clickCell(index: number): void {
  fireEvent.click(boardButton(index));
}

function startMatch(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Start match' }));
}

beforeEach(() => {
  bot.state.queue = [];
  bot.state.pending = null;
  bot.state.calls = 0;
});

describe('AiMatchPage', () => {
  it('starts from setup with default side and difficulty', () => {
    bot.state.queue = [{ cell: 4 }];
    renderAt('/games/tic-tac-toe/ai');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Tic-Tac-Toe vs AI' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^Player one/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^Medium/ })).toBeChecked();

    fireEvent.click(screen.getByRole('radio', { name: /^Player two/ }));
    fireEvent.click(screen.getByRole('radio', { name: /^Hard/ }));
    startMatch();

    expect(screen.getByRole('heading', { level: 1, name: 'Tic-Tac-Toe' })).toBeInTheDocument();
    expect(screen.getByText('You are Player two · Hard difficulty')).toBeInTheDocument();
  });

  it('lets the human move, announces the bot move, and shows the result', async () => {
    bot.state.queue = [{ cell: 3 }, { cell: 4 }];
    renderAt('/games/tic-tac-toe/ai');
    startMatch();

    expect(screen.getByText('Your turn')).toBeInTheDocument();

    clickCell(0);
    await waitFor(() => expect(boardButton(3).getAttribute('aria-label')).toContain('O'));
    expect(screen.getByRole('status')).toHaveTextContent('Bot moved. Your turn.');

    clickCell(1);
    await waitFor(() => expect(boardButton(4).getAttribute('aria-label')).toContain('O'));

    clickCell(2);

    const dialog = screen.getByRole('dialog', { name: 'Match result' });
    expect(within(dialog).getByText('You win!')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('You win!');
    expect(within(dialog).getByRole('button', { name: 'Rematch (swap sides)' })).toHaveFocus();
  });

  it('prevents human moves while the bot is thinking', async () => {
    let resolveBot!: (move: unknown) => void;
    bot.state.pending = new Promise((resolve) => {
      resolveBot = resolve;
    });

    renderAt('/games/tic-tac-toe/ai');
    fireEvent.click(screen.getByRole('radio', { name: /^Player two/ }));
    startMatch();

    expect(screen.getAllByText('Bot is thinking…').length).toBeGreaterThan(0);
    expect(boardButtons().every((button) => button.disabled)).toBe(true);

    fireEvent.click(boardButton(0));
    expect(boardButton(0).getAttribute('aria-label')).toContain('empty');

    resolveBot({ cell: 4 });
    await waitFor(() => expect(boardButton(4).getAttribute('aria-label')).toContain('X'));
    expect(screen.getByText('Your turn')).toBeInTheDocument();
    expect(boardButton(0).disabled).toBe(false);
  });

  it('swaps sides on rematch and lets the bot open the new match', async () => {
    bot.state.queue = [{ cell: 3 }, { cell: 4 }];
    renderAt('/games/tic-tac-toe/ai');
    startMatch();

    clickCell(0);
    await waitFor(() => expect(boardButton(3).getAttribute('aria-label')).toContain('O'));
    clickCell(1);
    await waitFor(() => expect(boardButton(4).getAttribute('aria-label')).toContain('O'));
    clickCell(2);

    bot.state.queue = [{ cell: 0 }];
    fireEvent.click(screen.getByRole('button', { name: 'Rematch (swap sides)' }));

    expect(screen.getByText('You are Player two · Medium difficulty')).toBeInTheDocument();
    await waitFor(() => expect(boardButton(0).getAttribute('aria-label')).toContain('X'));
    expect(screen.getByText('Your turn')).toBeInTheDocument();
  });

  it('opens the rules dialog without leaving the match', () => {
    renderAt('/games/tic-tac-toe/ai');
    startMatch();

    fireEvent.click(screen.getByRole('button', { name: 'Rules' }));

    expect(screen.getByRole('dialog', { name: 'Tic-Tac-Toe rules' })).toBeInTheDocument();
  });
});
