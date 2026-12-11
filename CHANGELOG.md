# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-12-11

Second tagged release. It delivers the M2 "Play vs AI" milestone and the
Hallmark-backed Arcade visual system.

### Features

- Add the generic `Bot<State, Move>` contract, `runBot` legality harness,
  `AbortSignal` cancellation, and a seeded RNG
  ([#17](https://github.com/uranium89/game-board-arena/issues/17),
  [PR #81](https://github.com/uranium89/game-board-arena/pull/81)).
- Add the seeded uniform random bot
  ([#18](https://github.com/uranium89/game-board-arena/issues/18),
  [PR #82](https://github.com/uranium89/game-board-arena/pull/82)).
- Add iterative-deepening alpha-beta minimax with move ordering, an optional
  transposition table, and a wall-clock budget
  ([#19](https://github.com/uranium89/game-board-arena/issues/19),
  [PR #83](https://github.com/uranium89/game-board-arena/pull/83)).
- Add shared Easy/Medium/Hard difficulty profiles and `docs/ai.md`
  ([#20](https://github.com/uranium89/game-board-arena/issues/20),
  [PR #84](https://github.com/uranium89/game-board-arena/pull/84)).
- Add a worker-backed `useBot` hook with cancellation and unmount cleanup
  ([#22](https://github.com/uranium89/game-board-arena/issues/22),
  [PR #86](https://github.com/uranium89/game-board-arena/pull/86)).
- Add the play-vs-AI setup and match flow, rematch side swap, thinking state,
  and live announcements
  ([#23](https://github.com/uranium89/game-board-arena/issues/23),
  [PR #87](https://github.com/uranium89/game-board-arena/pull/87)).
- Rebuild the shell and Arena catalog in the Arcade theme with `design.md`
  ([#78](https://github.com/uranium89/game-board-arena/issues/78),
  [PR #89](https://github.com/uranium89/game-board-arena/pull/89)).

### Tests

- Add the seeded bot arena benchmark (`pnpm bench:ai`) with an alternating-side
  win-rate matrix
  ([#21](https://github.com/uranium89/game-board-arena/issues/21),
  [PR #85](https://github.com/uranium89/game-board-arena/pull/85)).
- Add Hallmark render checks and Playwright visual QA for overflow, responsive
  captures, and reduced motion
  ([#79](https://github.com/uranium89/game-board-arena/issues/79),
  [PR #90](https://github.com/uranium89/game-board-arena/pull/90)).

### Chores

- Adopt the Hallmark design guardrails, vendored lint scripts, design preflight,
  and visual workflow docs
  ([#77](https://github.com/uranium89/game-board-arena/issues/77),
  [PR #88](https://github.com/uranium89/game-board-arena/pull/88)).
- Document the milestone release workflow in `SF.MD` (commit `df75138`).

### Deployment notes

- Set `APP_VERSION=0.2.0` in Vercel Preview and Production environment
  variables.
- No database schema changes are introduced by M2. Run `pnpm db:migrate` before
  promoting production traffic if the database is not already current.
- CI requires Chrome/Chromium for the Hallmark render and Playwright steps; the
  GitHub-hosted Ubuntu runner includes it.

## [0.1.0] - 2026-12-11

First tagged release. It contains the M0 foundation and the complete M1
"Engine & First Games" milestone.

### Features

- Initialize the pnpm monorepo with strict TypeScript
  ([#1](https://github.com/uranium89/game-board-arena/issues/1),
  [PR #57](https://github.com/uranium89/game-board-arena/pull/57)).
- Build the accessible, i18n-ready web app shell with Vite, React Router, and
  Tailwind CSS
  ([#6](https://github.com/uranium89/game-board-arena/issues/6),
  [PR #64](https://github.com/uranium89/game-board-arena/pull/64)).
- Add the Fastify server skeleton with Zod config, a health check, and the
  Vercel adapter
  ([#7](https://github.com/uranium89/game-board-arena/issues/7),
  [PR #63](https://github.com/uranium89/game-board-arena/pull/63)).
- Add the i18n foundation and locale infrastructure
  ([#56](https://github.com/uranium89/game-board-arena/issues/56),
  [PR #62](https://github.com/uranium89/game-board-arena/pull/62)).
- Add the pure `GameModule` contract, typed errors, and the game registry
  ([#9](https://github.com/uranium89/game-board-arena/issues/9),
  [PR #67](https://github.com/uranium89/game-board-arena/pull/67)).
- Implement the Tic-Tac-Toe rules module with full win and draw detection
  ([#11](https://github.com/uranium89/game-board-arena/issues/11),
  [PR #69](https://github.com/uranium89/game-board-arena/pull/69)).
- Implement the Connect Four rules module with gravity and all win directions
  ([#12](https://github.com/uranium89/game-board-arena/issues/12),
  [PR #70](https://github.com/uranium89/game-board-arena/pull/70)).
- Add the accessible, responsive `GridBoard` UI primitive
  ([#13](https://github.com/uranium89/game-board-arena/issues/13),
  [PR #71](https://github.com/uranium89/game-board-arena/pull/71)).
- Build the registry-driven Arena catalog page
  ([#14](https://github.com/uranium89/game-board-arena/issues/14),
  [PR #72](https://github.com/uranium89/game-board-arena/pull/72)).
- Add the local hot-seat match page with Tic-Tac-Toe and Connect Four
  ([#15](https://github.com/uranium89/game-board-arena/issues/15),
  [PR #73](https://github.com/uranium89/game-board-arena/pull/73)).
- Add the accessible per-game rules dialog
  ([#16](https://github.com/uranium89/game-board-arena/issues/16),
  [PR #74](https://github.com/uranium89/game-board-arena/pull/74)).

### Tests

- Add the reusable game-module conformance suite with 1000 seeded playouts
  ([#10](https://github.com/uranium89/game-board-arena/issues/10),
  [PR #68](https://github.com/uranium89/game-board-arena/pull/68)).

### CI

- Add the GitHub Actions workflow for lint, typecheck, tests, coverage, and
  build
  ([#3](https://github.com/uranium89/game-board-arena/issues/3),
  [PR #61](https://github.com/uranium89/game-board-arena/pull/61)).

### Documentation

- Add the README, CONTRIBUTING guide, and ADR-001
  ([#5](https://github.com/uranium89/game-board-arena/issues/5),
  [PR #60](https://github.com/uranium89/game-board-arena/pull/60)).
- Add Copilot instructions, issue templates, the PR template, and the product
  plan
  ([#4](https://github.com/uranium89/game-board-arena/issues/4),
  [PR #58](https://github.com/uranium89/game-board-arena/pull/58)).

### Chores

- Configure ESLint, Prettier, Husky, lint-staged, and commitlint
  ([#2](https://github.com/uranium89/game-board-arena/issues/2),
  [PR #59](https://github.com/uranium89/game-board-arena/pull/59)).
- Add Docker Compose PostgreSQL, the Drizzle initial migration, and database
  startup verification
  ([#8](https://github.com/uranium89/game-board-arena/issues/8),
  [PR #65](https://github.com/uranium89/game-board-arena/pull/65)).
- Configure Vercel monorepo preview and production deployment
  ([#55](https://github.com/uranium89/game-board-arena/issues/55),
  [PR #66](https://github.com/uranium89/game-board-arena/pull/66)).

### Deployment notes

- Set `APP_VERSION=0.1.0` in Vercel Preview and Production environment
  variables.
- Run `pnpm db:migrate` before promoting production traffic.
- M1 introduces no database schema migrations.
