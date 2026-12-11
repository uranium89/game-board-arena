# ADR-001: Monorepo Architecture and Core Technology Stack

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

Game Board Arena requires a shared rules engine, an AI bot engine that runs client-side in a Web Worker as well as in Node.js benchmarks, a strictly typed WebSocket/HTTP protocol, a modern accessible web frontend, and a low-overhead backend server capable of running locally and on Vercel.

We need a repository structure and technology stack that:

1. Prevents rule drift between client previews/AI and authoritative server validation.
2. Enforces strict type safety and schema validation at network boundaries.
3. Supports rapid local development and automated CI/CD checks.

## Decision

We adopt a **pnpm workspace monorepo** with strict **TypeScript** (`strict: true`, `noUncheckedIndexedAccess: true`) and ESM (`"type": "module"`):

- **Apps**
  - `apps/web`: **React**, **Vite**, **React Router**, and **Tailwind CSS** deployed as a static SPA on Vercel.
  - `apps/server`: **Fastify** with **Zod** config validation, **Pino** JSON logging, and **Drizzle ORM** backed by **PostgreSQL** (with a Vercel serverless entry point for HTTP endpoints).
- **Shared Packages**
  - `packages/protocol`: Versioned **Zod** schemas shared by `apps/web` and `apps/server`.
  - `packages/game-engine`: Pure, deterministic `GameModule` abstractions and game implementations.
  - `packages/game-ai`: Generic `Bot` implementations (random, iterative-deepening alpha-beta minimax) consuming `game-engine`.
- **Tooling & Testing**
  - **Vitest** for unit and integration testing across all workspaces.
  - **ESLint** (`typescript-eslint` strict, `no-explicit-any`), **Prettier**, **Husky**, **lint-staged**, and **commitlint**.

## Alternatives Considered

1. **Separate repositories for frontend, backend, and shared packages**:
   - Rejected because publishing and synchronizing package versions on every protocol or game rule change adds high friction.
2. **Next.js full-stack monolith**:
   - Rejected because online multiplayer requires stateful WebSocket rooms and server-side authoritative timers (`apps/server`) alongside pure client-side Web Worker AI and SPA routing (`apps/web`). Keeping `apps/web` (Vite SPA) and `apps/server` (Fastify) separate cleanly isolates stateful WebSocket concerns while remaining Vercel-compatible for HTTP.
3. **NestJS or Express for the backend**:
   - Rejected: Express lacks built-in schema validation, structured Pino logging, and `.inject()` testing ergonomics; NestJS introduces heavy decorator/DI boilerplate not needed for a focused game server.

## Consequences

- **Positive**:
  - Single source of truth for game rules, AI, and protocol schemas across client and server.
  - Fast incremental builds and strict typechecking via TypeScript project references (`tsc -b`).
  - Uniform testing and linting commands (`pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`) across the entire codebase.
- **Negative / Trade-offs**:
  - All workspaces must stay compatible with ESM and strict TypeScript settings.
  - Stateful WebSocket matchmaking (`M3`) will require a persistent Node runtime (or dedicated realtime host) in addition to Vercel's serverless HTTP adapter for `/health` and REST endpoints.
