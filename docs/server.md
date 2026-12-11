# Fastify Server Architecture & Vercel Adapter

`apps/server` provides a Fastify HTTP server with Zod-validated environment configuration, Pino JSON logging, PostgreSQL connectivity verification via Drizzle + `pg`, graceful shutdown, and an explicit Vercel serverless adapter.

## Environment Variables

Required and optional environment variables are listed in [`.env.example`](../.env.example). Invalid values fail fast at startup with a `ConfigValidationError` listing every invalid field.

| Variable       | Default       | Local Usage                                                                       | Vercel Environment Mapping                                                                                                                                      |
| -------------- | ------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`     | `development` | Set to `development` or `test`                                                    | Automatically set to `production` (or `preview`)                                                                                                                |
| `PORT`         | `3001`        | Local HTTP bind port                                                              | Ignored by serverless adapter; managed by Vercel runtime                                                                                                        |
| `HOST`         | `0.0.0.0`     | Local HTTP bind host                                                              | Ignored by serverless adapter                                                                                                                                   |
| `LOG_LEVEL`    | `info`        | Pino JSON log level (`fatal`..`silent`)                                           | Configure per Vercel environment (`info` in production, `debug` in preview if needed)                                                                           |
| `APP_VERSION`  | `0.2.0`       | Reported by `GET /health`                                                         | Set in Vercel Project Environment Variables or release build                                                                                                    |
| `DATABASE_URL` | _optional_    | `postgresql://postgres:postgres@localhost:5432/game_board_arena` (Docker Compose) | Set `DATABASE_URL` per Vercel environment (Preview & Production) to your managed PostgreSQL connection string (with TLS/pooling params as required by provider) |

When `DATABASE_URL` is configured, the server verifies connectivity (`SELECT 1`) during startup (`onReady`) and closes the connection pool on shutdown (`onClose`). If `DATABASE_URL` is omitted (e.g. unit tests or pre-DB preview checks), the startup connectivity check is skipped with a warning log.

## Local Database (Docker Compose + Drizzle)

Start PostgreSQL locally and apply Drizzle migrations:

```bash
pnpm db:up
pnpm db:migrate
```

Stop the local database container when finished:

```bash
pnpm db:down
```

To generate a new Drizzle migration after editing `apps/server/src/db/schema.ts`:

```bash
pnpm db:generate
```

## Endpoints

- `GET /health` (and `GET /api/health`): returns `{ "status": "ok", "version": "<APP_VERSION>" }`.

## Local Execution

```bash
# Development (watch mode)
pnpm --filter server dev

# Production build & start
pnpm --filter server build
pnpm --filter server start
```

`apps/server/src/main.ts` listens on `HOST:PORT` and registers `SIGINT`/`SIGTERM` handlers to close Fastify gracefully.

## Vercel Serverless Adapter

`apps/server/src/vercel.ts` exports a default Node.js serverless handler `(req, res) => Promise<void>`:

- Lazily initializes and caches `app.ready()` across warm serverless invocations (`getVercelApp()`).
- Forwards incoming Node HTTP requests into Fastify via `app.server.emit('request', req, res)`.
- Uses the Node.js runtime (`@vercel/node` / Vercel Node.js Functions) rather than Edge runtime because Fastify, Pino, and `pg` rely on Node APIs.
