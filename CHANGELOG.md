# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
