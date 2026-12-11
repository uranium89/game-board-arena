# Copilot Instructions — Game Board Arena

## Project Overview

Game Board Arena is a TypeScript pnpm monorepo for playing classic board games locally, against AI bots, and online with multiplayer matchmaking, ratings, and replays.

## Workspace Layout

- `apps/web` (`web`): React + Vite + Tailwind CSS SPA frontend (Vercel-hosted)
- `apps/server` (`server`): Fastify API & WebSocket server with Zod config validation, Pino logging, Drizzle ORM, and Vercel serverless entry
- `packages/protocol` (`@game-board-arena/protocol`): Versioned Zod schemas and WebSocket/HTTP message types
- `packages/game-engine` (`@game-board-arena/game-engine`): Pure, deterministic `GameModule` interfaces, registry, and game implementations
- `packages/game-ai` (`@game-board-arena/game-ai`): Bot interfaces, seeded RNG, minimax/alpha-beta, and difficulty profiles

## Coding & TypeScript Standards

- **Strict TypeScript**: `strict: true` and `noUncheckedIndexedAccess: true` are enforced in `tsconfig.base.json`.
- **No `any`**: ESLint enforces `typescript-eslint` strict rules and `@typescript-eslint/no-explicit-any`.
- **Module System**: ESM (`"type": "module"`) across all packages; use `.js` extensions in relative TS imports where required by TypeScript ESM resolution.
- **Formatting**: Prettier is enforced via lint-staged and CI.
- **i18n**: Never hard-code user-facing UI strings in `apps/web`; use the repository i18n framework and English locale resources.
- **Validation**: Parse external input, environment config, and protocol payloads with Zod at boundaries.

## Testing & Verification

- Use **Vitest** (`pnpm test`) for unit and integration tests (`apps/server` uses Fastify `.inject()`).
- Keep tests deterministic (use seeded RNGs for game engines and bots).
- Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` before opening a PR.

## Git & GitOps Workflow

- Branch names follow `<type>/<issue-number>-<short-slug>` (e.g. `feat/12-token-refresh`, `bug/34-null-user-crash`).
- Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `test:`, `refactor:`, `perf:`, `build:`).
- PRs must reference `Closes #<number>`, summarize changes, verify Acceptance Criteria, and include test evidence.
- Never commit secrets or `.env` files; document variables in `.env.example`.
