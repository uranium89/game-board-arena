import { useCallback, useRef, useState } from 'react';
import type { AnyGameModule } from '@game-board-arena/game-engine';
import {
  createLocalMatch,
  playLocalMove,
  type LocalMatchState,
  type LocalMoveOutcome,
} from './localMatch.js';

export interface UseLocalMatchResult {
  /** Current immutable match snapshot. */
  readonly match: LocalMatchState;
  /** Attempts a move; rejected moves leave the match untouched. */
  readonly move: (move: unknown) => LocalMoveOutcome;
  /** Starts a fresh match with the same module. */
  readonly rematch: () => LocalMatchState;
}

/**
 * React binding for a local hot-seat match.
 *
 * The hook owns only generic `GameModule` state and contains no game-specific
 * branches. It updates a ref alongside React state so rapid clicks are applied
 * against the latest position even before React re-renders.
 */
export function useLocalMatch(module: AnyGameModule): UseLocalMatchResult {
  const [match, setMatch] = useState<LocalMatchState>(() => createLocalMatch(module));
  const matchRef = useRef(match);

  const move = useCallback(
    (candidate: unknown): LocalMoveOutcome => {
      const outcome = playLocalMove(module, matchRef.current, candidate);
      if (outcome.accepted) {
        matchRef.current = outcome.match;
        setMatch(outcome.match);
      }
      return outcome;
    },
    [module],
  );

  const rematch = useCallback((): LocalMatchState => {
    const next = createLocalMatch(module);
    matchRef.current = next;
    setMatch(next);
    return next;
  }, [module]);

  return { match, move, rematch };
}
