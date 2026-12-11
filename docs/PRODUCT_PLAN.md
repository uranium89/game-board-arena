# Product Plan — Game Board Arena

## Vision

Game Board Arena is an accessible, multi-game web platform where players can play classic abstract strategy board games locally (hot-seat), offline against configurable AI opponents, and online with real-time matchmaking, spectator support, profiles, and Elo rankings.

## Core Architecture

- **Monorepo**: `pnpm` workspaces with strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`).
- **Apps**:
  - `apps/web` (`web`): React, Vite, React Router, Tailwind CSS, i18n-first UI, Web Worker AI execution, deployed to Vercel.
  - `apps/server` (`server`): Fastify HTTP + WebSocket server, Zod config validation, Pino JSON logging, Drizzle ORM + PostgreSQL, with Vercel serverless adapter support.
- **Shared Packages**:
  - `packages/protocol` (`@game-board-arena/protocol`): Versioned Zod schemas for client/server WebSocket and HTTP messages.
  - `packages/game-engine` (`@game-board-arena/game-engine`): Pure deterministic `GameModule` contract, conformance suite, registry, and game rules modules.
  - `packages/game-ai` (`@game-board-arena/game-ai`): Generic `Bot<State, Move>` interface, seeded RNG, alpha-beta minimax, and difficulty profiles.

## Milestones

### M0 — Foundation

Establish a healthy, deployable repository with strict tooling, CI, docs, i18n infrastructure, web shell, Fastify server skeleton, local PostgreSQL environment, and Vercel preview/production deployment.

- **M0-01** (`#1`): Initialize pnpm monorepo with strict TypeScript
- **M0-02** (`#2`): Linting, formatting, and commit hooks
- **M0-03** (`#3`): CI workflow for lint, typecheck, test, and build
- **M0-04** (`#4`): Copilot instructions, issue templates, and PR template
- **M0-05** (`#5`): README, CONTRIBUTING, and ADR-001
- **M0-06** (`#6`): Web app shell (React, Router, Tailwind, i18n, Vercel SPA routing)
- **M0-07** (`#7`): Fastify server skeleton (Zod config, `/health`, Pino, Vercel serverless entry)
- **M0-08** (`#8`): Local development environment with Docker Compose + Drizzle initial migration
- **M0-09** (`#55`): Vercel preview and production deployment
- **M0-10** (`#56`): i18n foundation and locale infrastructure

### M1 — Engine & First Games

Deliver the core `GameModule` interface, conformance test harness, Tic-Tac-Toe, Connect Four, accessible board UI primitives, game catalog Arena page, local hot-seat play, and rules dialog.

- **M1-01** to **M1-08** (`#9`–`#16`)

### M2 — Play vs AI

Deliver generic bots (random, iterative-deepening alpha-beta minimax), Easy/Medium/Hard difficulty profiles, AI arena benchmark script (`pnpm bench:ai`), Web Worker execution, and play-vs-AI match flow.

- **M2-01** to **M2-07** (`#17`–`#23`)

### M3 — Online Multiplayer

Deliver versioned WebSocket protocol, guest sessions, room manager, authoritative match runner, lobby & match UI, quick-match queue with AI fallback, turn timers, disconnect/reconnect grace, resign/draw/rematch, match persistence, abuse protection, and spectator mode.

- **M3-01** to **M3-13** (`#24`–`#36`)

### M4 — Accounts & Ranking

Deliver OAuth PKCE sign-in (GitHub & Google) with guest match merge, profile/settings, per-game Elo ratings, match history & replay viewer, and leaderboards.

- **M4-01** to **M4-05** (`#37`–`#41`)

### M5 — More Games

Expand the game library with Checkers, Gomoku, Reversi, a Chess + Stockfish WASM spike, and a game scaffolding generator (`pnpm new:game`).

- **M5-01** to **M5-05** (`#42`–`#46`)

### M6 — Launch Readiness

Complete accessibility audit, full English and Vietnamese localization, Playwright E2E suite, observability, security hardening, staging/production deployment pipeline, performance budgets, and WebSocket load testing.

- **M6-01** to **M6-08** (`#47`–`#54`)
