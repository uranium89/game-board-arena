import {
  GameRegistry,
  registerBuiltInGames,
  type AnyGameModule,
} from '@game-board-arena/game-engine';

/**
 * Lightweight view model consumed by the Arena catalog.
 *
 * Keeping the UI independent of generic game state means adding a module only
 * requires registering it — no catalog or page changes.
 */
export interface CatalogGame {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
}

const registry = new GameRegistry();
registerBuiltInGames(registry);

/** Projects a registered game module onto catalog metadata. */
export function toCatalogGame(module: AnyGameModule): CatalogGame {
  return {
    id: module.id,
    name: module.name,
    description: module.description,
    minPlayers: module.minPlayers,
    maxPlayers: module.maxPlayers,
  };
}

/**
 * Returns every registered game in display order.
 *
 * New games appear automatically once they are part of the built-in registry.
 */
export function listCatalogGames(): readonly CatalogGame[] {
  return registry.list().map(toCatalogGame);
}

/** Returns a registered module by id, or `null` when the id is unknown. */
export function getCatalogGameModule(id: string): AnyGameModule | null {
  return registry.has(id) ? registry.get(id) : null;
}
