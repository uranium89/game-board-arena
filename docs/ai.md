# AI opponents

The `@game-board-arena/game-ai` package contains generic, deterministic bots
that work with any `GameModule`. Bots never mutate game state and only return
moves reported by `module.getLegalMoves`. The `runBot` harness is the single
boundary between AI and a match and throws `IllegalBotMoveError` if a bot ever
returns an illegal move.

## API

```ts
import {
  createBotForDifficulty,
  createRandomBot,
  createMinimaxBot,
  runBot,
} from '@game-board-arena/game-ai';

const move = runBot(
  createBotForDifficulty('hard', { timeBudgetMs: 750 }),
  module,
  state,
  { signal }, // optional AbortSignal
);
```

- `createRandomBot({ seed })` picks a uniformly random legal move.
- `createMinimaxBot({ maxDepth, timeBudgetMs, useTranspositionTable })` runs
  iterative-deepening alpha-beta minimax with move ordering and an optional
  transposition table.
- `createBotForDifficulty(difficulty, overrides)` builds the profile described
  below.
- `runBot(bot, module, state, options)` validates legality and cancellation.

## Difficulty profiles

The shared enum is `AI_DIFFICULTIES = ['easy', 'medium', 'hard']`, with
`DEFAULT_AI_DIFFICULTY = 'medium'`. The web UI uses the same enum, so adding a
profile requires no UI-specific mapping.

| Profile  | Behavior                                                                                                           | Search          | Budget  |
| -------- | ------------------------------------------------------------------------------------------------------------------ | --------------- | ------- |
| `easy`   | Takes an immediate win, otherwise avoids moves that allow an immediate loss, otherwise plays a seeded random move. | 1-ply heuristic | 50 ms   |
| `medium` | Depth-limited minimax with a 20% chance of a seeded random legal move.                                             | Depth 3         | 300 ms  |
| `hard`   | Full iterative-deepening alpha-beta search with no random moves.                                                   | Depth up to 8   | 1000 ms |

Profiles are defined in `AI_PROFILES` and can be overridden per call:

```ts
createBotForDifficulty('medium', {
  maxDepth: 4,
  timeBudgetMs: 500,
  randomMoveChance: 0.1,
  seed: 'campaign-42',
});
```

Overrides exist so a game can tune strength without redefining the shared
profiles or the UI enum.

## Determinism

- Every random choice is derived from a seed plus `module.serialize(state)`.
- The same seed and position always produce the same move.
- Minimax tie-breaks are deterministic and independent of ambient randomness.
- Benchmarks set an explicit seed so a run is reproducible.

## Cancellation and time budgets

- Every bot accepts an optional `AbortSignal`. Aborted decisions throw
  `BotAbortedError` (name `AbortError`).
- Minimax checks the signal and wall clock every 32 nodes and returns the best
  move from the last fully completed depth.
- The Web Worker integration runs the same bots off the main thread and
  terminates the worker when a match is abandoned.

## Testing

- `pnpm --filter @game-board-arena/game-ai test` covers legality, seeded
  determinism, perfect Tic-Tac-Toe play, Connect Four forced wins in 1/2/3, and
  the time budget.
- `pnpm bench:ai` runs the seeded bot arena benchmark and prints a win-rate
  matrix. Profiles are depth-capped for the benchmark so the matrix is
  machine-independent; the win rate is the share of decisive games won, with
  draws reported separately. `pnpm bench:ai -- --check` exits non-zero if Hard
  wins less than 90% against Easy.
