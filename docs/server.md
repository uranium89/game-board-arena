# Fastify Server Architecture & Vercel Adapter

`apps/server` provides a Fastify HTTP server with Zod-validated environment configuration, Pino JSON logging, graceful shutdown, and an explicit Vercel serverless adapter.

## Environment Variables

Required and optional environment variables are listed in [`.env.example`](../.env.example). Invalid values fail fast at startup with a `ConfigValidationError` listing every invalid field.

| Variable      | Default       | Local Usage                             | Vercel Environment Mapping                                                            |
| ------------- | ------------- | --------------------------------------- | ------------------------------------------------------------------------------------- |
| `NODE_ENV`    | `development` | Set to `development` or `test`          | Automatically set to `production` (or `preview` mapped via `production`)              |
| `PORT`        | `3001`        | Local HTTP bind port                    | Ignored by serverless adapter; managed by Vercel runtime                              |
| `HOST`        | `0.0.0.0`     | Local HTTP bind host                    | Ignored by serverless adapter                                                         |
| `LOG_LEVEL`   | `info`        | Pino JSON log level (`fatal`..`silent`) | Configure per Vercel environment (`info` in production, `debug` in preview if needed) |
| `APP_VERSION` | `0.0.1`       | Reported by `GET /health`               | Set in Vercel Project Environment Variables or release build                          |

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
- Uses the Node.js runtime (`@vercel/node` / Vercel Node.js Functions) rather than Edge runtime because Fastify relies on Node `http` and Pino streams.
