import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from './App.js';
import { createI18nInstance, createMemoryLocalePersistence } from './i18n/index.js';

function renderAtRoute(initialEntry: string) {
  const { instance } = createI18nInstance({
    persistence: createMemoryLocalePersistence('en'),
  });

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <App i18n={instance} />
    </MemoryRouter>,
  );
}

describe('Web App Shell', () => {
  it('renders header, main, footer landmarks and skip-to-content link on /', () => {
    renderAtRoute('/');

    expect(screen.getByRole('banner')).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toHaveAttribute('href', '#main-content');

    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Select display language' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Arena' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('renders the /games/:gameId route with parameterized gameId', () => {
    renderAtRoute('/games/connect-four');

    expect(screen.getByRole('heading', { name: 'Game: connect-four' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to Arena' })).toHaveAttribute('href', '/');
  });

  it('renders 404 route for unknown paths', () => {
    renderAtRoute('/does-not-exist');

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to Arena' })).toHaveAttribute('href', '/');
  });
});
