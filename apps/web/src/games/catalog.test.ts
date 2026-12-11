import { builtInGameModules } from '@game-board-arena/game-engine';
import { describe, expect, it } from 'vitest';
import { listCatalogGames, toCatalogGame } from './catalog.js';

describe('catalog', () => {
  it('lists every built-in game in display order', () => {
    expect(listCatalogGames().map((game) => game.id)).toEqual(
      builtInGameModules.map((module) => module.id),
    );
    expect(listCatalogGames().map((game) => game.name)).toEqual(['Tic-Tac-Toe', 'Connect Four']);
  });

  it('projects game modules onto catalog metadata', () => {
    const module = builtInGameModules[0];
    if (!module) {
      throw new Error('Expected at least one built-in game');
    }

    expect(toCatalogGame(module)).toEqual({
      id: 'tic-tac-toe',
      name: 'Tic-Tac-Toe',
      description: module.description,
      minPlayers: 2,
      maxPlayers: 2,
    });
  });
});
