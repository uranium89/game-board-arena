import type { GameRenderer } from './types.js';
import { ConnectFourRenderer } from './ConnectFourRenderer.js';
import { TicTacToeRenderer } from './TicTacToeRenderer.js';

export type { GameRenderer, GameRendererProps } from './types.js';
export { ConnectFourRenderer } from './ConnectFourRenderer.js';
export { TicTacToeRenderer } from './TicTacToeRenderer.js';

const RENDERERS: readonly GameRenderer[] = [
  { gameId: 'tic-tac-toe', Component: TicTacToeRenderer },
  { gameId: 'connect-four', Component: ConnectFourRenderer },
];

/** Returns the renderer registered for a game id, or `null` when unknown. */
export function getGameRenderer(gameId: string): GameRenderer | null {
  return RENDERERS.find((renderer) => renderer.gameId === gameId) ?? null;
}
