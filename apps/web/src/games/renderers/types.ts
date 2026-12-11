import type { ComponentType } from 'react';
import type { GameResult } from '@game-board-arena/game-engine';

/**
 * Props passed by the generic local-match controller to a game renderer.
 *
 * `state` and `lastMove` are intentionally untyped here; each renderer narrows
 * them to its own module types in one place, which keeps the controller free of
 * game-specific branches.
 */
export interface GameRendererProps {
  /** Current module state. */
  readonly state: unknown;
  /** Result once the match is over, otherwise `null`. */
  readonly result: GameResult | null;
  /** Most recent move, or `null` before the first move. */
  readonly lastMove: unknown | null;
  /** `true` when the board must not accept moves. */
  readonly disabled: boolean;
  /** Called when the player requests a move. */
  readonly onMove: (move: unknown) => void;
  /** Polite live-region message. */
  readonly announcement?: string;
  /** Assertive live-region message. */
  readonly urgentAnnouncement?: string;
}

/** A per-game React renderer registered by game id. */
export interface GameRenderer {
  /** Module id this renderer handles. */
  readonly gameId: string;
  /** Board component for the game. */
  readonly Component: ComponentType<GameRendererProps>;
}
