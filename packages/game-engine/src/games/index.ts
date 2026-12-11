import { gameRegistry, type GameRegistry } from '../registry.js';
import type { AnyGameModule } from '../types.js';
import { connectFourModule } from './connect-four.js';
import { ticTacToeModule } from './tic-tac-toe.js';

export {
  CONNECT_FOUR_CELLS,
  CONNECT_FOUR_COLUMNS,
  CONNECT_FOUR_ID,
  CONNECT_FOUR_ROWS,
  connectFourModule,
} from './connect-four.js';
export type { ConnectFourCell, ConnectFourMove, ConnectFourState } from './connect-four.js';
export { TIC_TAC_TOE_ID, ticTacToeModule } from './tic-tac-toe.js';
export type { TicTacToeCell, TicTacToeMove, TicTacToeState } from './tic-tac-toe.js';

/**
 * Every game module shipped with the platform.
 *
 * The order is the display order used by the Arena catalog.
 */
export const builtInGameModules: readonly AnyGameModule[] = [ticTacToeModule, connectFourModule];

/**
 * Registers every built-in game in a registry.
 *
 * Call once during application startup. Tests should create an isolated
 * `GameRegistry` instead of using the process-wide one.
 */
export function registerBuiltInGames(registry: GameRegistry = gameRegistry): void {
  for (const module of builtInGameModules) {
    if (!registry.has(module.id)) {
      registry.register(module);
    }
  }
}
