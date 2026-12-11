# Game Board Arena

[![CI](https://github.com/uranium89/game-board-arena/actions/workflows/ci.yml/badge.svg)](https://github.com/uranium89/game-board-arena/actions/workflows/ci.yml)
[![Vercel](https://img.shields.io/github/deployments/uranium89/game-board-arena/Production?label=vercel&logo=vercel)](https://vercel.com)

An accessible, multi-game strategy board game platform supporting local hot-seat play, configurable AI opponents, and real-time online multiplayer with ratings and replays.

## Vision

Game Board Arena separates pure, deterministic game rules and AI algorithms into shared TypeScript packages so the same engine runs identically in the browser (local play, Web Worker bots, replay viewer) and on the server (authoritative multiplayer validation).

## Architecture

```mermaid
flowchart LR
  Web["apps/web (React + Vite + Tailwind)"] -->|HTTP / WebSocket| Server["apps/server (Fastify + Zod + Drizzle)"]
  Server --> DB[("PostgreSQL")]
  Web --> Engine["packages/game-engine"]
  Web --> AI["packages/game-ai"]
  Web --> Protocol["packages/protocol"]
  Server --> Engine
  Server --> AI
  Server --> Protocol
  AI --> Engine
  Engine --> Protocol
```

## Workspace Layout

| Path                   | Package Name                    | Purpose                                                             |
| ---------------------- | ------------------------------- | ------------------------------------------------------------------- |
| `apps/web`             | `web`                           | Browser frontend (Vite, React, React Router, Tailwind, i18n)        |
| `apps/server`          | `server`                        | Backend API & WebSocket server (Fastify, Pino, Drizzle)             |
| `packages/protocol`    | `@game-board-arena/protocol`    | Versioned Zod schemas for HTTP & WebSocket messages                 |
| `packages/game-engine` | `@game-board-arena/game-engine` | Deterministic `GameModule` interface, registry, and game rules      |
| `packages/game-ai`     | `@game-board-arena/game-ai`     | Bot interfaces, seeded RNG, minimax/alpha-beta, difficulty profiles |

## Quick Start

### Prerequisites

- **Node.js** `>= 22.0.0` (pinned to `26` in `.nvmrc`)
- **pnpm** `>= 10.0.0` (`npm install -g pnpm`)
- **Docker** (optional, for local PostgreSQL via Docker Compose)

### Setup & Verification

```bash
# 1. Clone the repository
git clone https://github.com/uranium89/game-board-arena.git
cd game-board-arena

# 2. Install dependencies
pnpm install

# 3. (Optional) Copy environment variables and start local PostgreSQL
cp .env.example .env
pnpm db:up
pnpm db:migrate

# 4. Build all packages and apps
pnpm build

# 5. Run typecheck, lint, and tests
pnpm typecheck
pnpm lint
pnpm test
```

### Common Workspace Commands

```bash
# Run development servers in parallel
pnpm dev

# Run a command for a specific app or package
pnpm --filter web test
pnpm --filter server test
pnpm --filter @game-board-arena/game-engine test

# Format files with Prettier
pnpm format
```

## Documentation

- [Product Plan](docs/PRODUCT_PLAN.md)
- [Contributing Guide](CONTRIBUTING.md)
- [ADR-001: Architecture and Stack](docs/adr/ADR-001-architecture-and-stack.md)
- [Server & Database Guide](docs/server.md)
- [Internationalization (i18n) Guide](docs/i18n.md)
