# Vercel Deployment Guide

Game Board Arena is configured as a Vercel-compatible pnpm monorepo using root [`vercel.json`](../vercel.json), serving the Vite static SPA (`apps/web/dist`) alongside the Fastify serverless API (`api/[...route].ts` -> `apps/server/src/vercel.ts`).

## Architecture & Routing

- **Install command**: `pnpm install --frozen-lockfile`
- **Build command**: `pnpm build` (builds `packages/*`, `apps/server`, and `apps/web`)
- **Static output directory**: `apps/web/dist`
- **Serverless entry**: `api/[...route].ts` delegates Node.js HTTP requests to `apps/server/dist/vercel.js`
- **Rewrites** (in `vercel.json`):
  - `/health` -> `/api/health` (Fastify health endpoint returning `{ "status": "ok", "version": "..." }`)
  - `/((?!api/).*)` -> `/index.html` (SPA fallback for `/`, `/games/:gameId`, and client-side 404)

## Environment Variables

Configure environment variables in **Vercel Project Settings -> Environment Variables** (or `vercel env add`) separately for **Preview** and **Production**. Do not commit secrets or `.env*` files; [`.env.example`](../.env.example) documents the required schema:

| Variable       | Preview                                         | Production             | Notes                                    |
| -------------- | ----------------------------------------------- | ---------------------- | ---------------------------------------- |
| `NODE_ENV`     | `production` (default on Vercel)                | `production`           | Validated by `apps/server/src/config.ts` |
| `LOG_LEVEL`    | `info` or `debug`                               | `info`                 | Pino JSON log level                      |
| `APP_VERSION`  | Release/commit identifier                       | Release version        | Returned by `GET /health`                |
| `DATABASE_URL` | Optional in M0; preview DB URL when provisioned | Managed PostgreSQL URL | Verified at startup when set             |

## Preview Deployments

1. Vercel's GitHub integration is connected to `uranium89/game-board-arena`.
2. Every pull request automatically triggers a **Preview Deployment** with a unique URL serving both the web app (`/`, `/games/:gameId`) and `GET /health`.
3. Manual preview deployments can also be triggered locally via:

   ```bash
   vercel deploy
   ```

## Production Deployment

1. Merging a PR into `main` triggers the **Production Deployment** automatically via Vercel Git integration.
2. Manual production promotion/deployment via CLI:

   ```bash
   vercel deploy --prod
   ```

3. Verify production health after deploy:

   ```bash
   curl -fsS https://<your-production-domain>/health
   ```
