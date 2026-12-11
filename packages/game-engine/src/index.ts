import { getProtocolVersion } from '@game-board-arena/protocol';

export {
  DuplicateGameIdError,
  IllegalMoveError,
  InvalidGameStateError,
  UnknownGameError,
} from './errors.js';
export {
  GameRegistry,
  cloneState,
  gameRegistry,
  getGame,
  hasGame,
  listGames,
  registerGame,
} from './registry.js';
export { otherPlayer } from './types.js';
export type { AnyGameModule, GameModule, GameResult, PlayerIndex } from './types.js';
export {
  TIC_TAC_TOE_ID,
  builtInGameModules,
  registerBuiltInGames,
  ticTacToeModule,
} from './games/index.js';
export type { TicTacToeCell, TicTacToeMove, TicTacToeState } from './games/index.js';

export function getEngineInfo(): { protocolVersion: number } {
  return { protocolVersion: getProtocolVersion() };
}
