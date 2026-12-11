import { DuplicateGameIdError, UnknownGameError } from './errors.js';
import type { AnyGameModule, GameModule } from './types.js';

/**
 * In-memory registry of game modules.
 *
 * Registries are intentionally simple and side-effect free: they do not touch
 * the DOM or the file system. Applications typically create one registry at
 * startup and register the built-in games into it.
 */
export class GameRegistry {
  readonly #modules = new Map<string, AnyGameModule>();

  /**
   * Registers a game module.
   *
   * @throws {DuplicateGameIdError} When a module with the same id already
   * exists.
   */
  register<State, Move>(module: GameModule<State, Move>): void {
    if (this.#modules.has(module.id)) {
      throw new DuplicateGameIdError(module.id);
    }
    this.#modules.set(module.id, module as AnyGameModule);
  }

  /**
   * Returns the module registered under `id`.
   *
   * @throws {UnknownGameError} When no module is registered with `id`.
   */
  get(id: string): AnyGameModule {
    const module = this.#modules.get(id);
    if (!module) {
      throw new UnknownGameError(id);
    }
    return module;
  }

  /** Returns `true` when a module is registered under `id`. */
  has(id: string): boolean {
    return this.#modules.has(id);
  }

  /** Returns every registered module in registration order. */
  list(): readonly AnyGameModule[] {
    return Array.from(this.#modules.values());
  }

  /** Number of registered modules. */
  get size(): number {
    return this.#modules.size;
  }
}

/**
 * Process-wide registry used by the application shell.
 *
 * Prefer an isolated {@link GameRegistry} in tests so registrations do not leak
 * between suites.
 */
export const gameRegistry = new GameRegistry();

/**
 * Registers a module in the process-wide registry.
 *
 * @throws {DuplicateGameIdError} When the id is already registered.
 */
export function registerGame<State, Move>(module: GameModule<State, Move>): void {
  gameRegistry.register(module);
}

/**
 * Looks up a module in the process-wide registry.
 *
 * @throws {UnknownGameError} When the id is not registered.
 */
export function getGame(id: string): AnyGameModule {
  return gameRegistry.get(id);
}

/** Lists modules in the process-wide registry. */
export function listGames(): readonly AnyGameModule[] {
  return gameRegistry.list();
}

/** Returns `true` when the process-wide registry contains `id`. */
export function hasGame(id: string): boolean {
  return gameRegistry.has(id);
}

/**
 * Returns a copy of `state` that shares no mutable structure with the input.
 *
 * Rules modules should use this (or their own deep copy) inside
 * `applyMove` so callers can safely keep historical states for undo and
 * replay.
 */
export function cloneState<State>(state: State): State {
  return JSON.parse(JSON.stringify(state)) as State;
}
