import http from 'node:http';
import { Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { buildServer, parseEnv, resetVercelAppCache, vercelHandler } from './index.js';

describe('server HTTP app and Vercel adapter', () => {
  afterEach(() => {
    resetVercelAppCache();
  });

  it('returns { status: "ok", version } on GET /health via Fastify inject', async () => {
    const config = parseEnv({ APP_VERSION: '1.2.3', LOG_LEVEL: 'silent' });
    const app = buildServer({ config });

    try {
      const response = await app.inject({
        method: 'GET',
        url: '/health',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        status: 'ok',
        version: '1.2.3',
      });

      const apiResponse = await app.inject({
        method: 'GET',
        url: '/api/health',
      });
      expect(apiResponse.statusCode).toBe(200);
      expect(apiResponse.json()).toEqual({
        status: 'ok',
        version: '1.2.3',
      });
    } finally {
      await app.close();
    }
  });

  it('emits structured Pino JSON logs for requests', async () => {
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(chunk.toString('utf8'));
        callback();
      },
    });
    const config = parseEnv({ LOG_LEVEL: 'info' });
    const app = buildServer({
      config,
      logger: {
        level: config.LOG_LEVEL,
        stream,
      },
    });

    try {
      await app.inject({ method: 'GET', url: '/health' });
      expect(chunks.length).toBeGreaterThan(0);
      const parsed = JSON.parse(chunks[0] ?? '{}') as Record<string, unknown>;
      expect(parsed).toHaveProperty('level');
      expect(parsed).toHaveProperty('msg');
    } finally {
      await app.close();
    }
  });

  it('dispatches HTTP requests through the Vercel serverless handler', async () => {
    const server = http.createServer((req, res) => {
      void vercelHandler(req, res);
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });

    try {
      const address = server.address();
      if (!address || typeof address === 'string') {
        throw new Error('Expected ephemeral TCP port');
      }

      const body = await new Promise<{ statusCode: number; body: string }>((resolve, reject) => {
        http
          .get(`http://127.0.0.1:${address.port}/health`, (res) => {
            let data = '';
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => {
              data += chunk;
            });
            res.on('end', () => {
              resolve({ statusCode: res.statusCode ?? 0, body: data });
            });
          })
          .on('error', reject);
      });

      expect(body.statusCode).toBe(200);
      expect(JSON.parse(body.body)).toEqual({
        status: 'ok',
        version: '0.2.0',
      });
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('verifies DATABASE_URL at startup and fails fast when unreachable', async () => {
    const verifiedUrls: string[] = [];
    const okApp = buildServer({
      config: parseEnv({
        LOG_LEVEL: 'silent',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/game_board_arena',
      }),
      verifyDatabase: async (url) => {
        verifiedUrls.push(url);
      },
    });

    try {
      await okApp.ready();
      expect(verifiedUrls).toEqual([
        'postgresql://postgres:postgres@localhost:5432/game_board_arena',
      ]);
    } finally {
      await okApp.close();
    }

    // Real pg connection failure against a closed port fails fast at ready().
    const closedServer = http.createServer();
    await new Promise<void>((resolve) => closedServer.listen(0, '127.0.0.1', () => resolve()));
    const closedAddr = closedServer.address();
    if (!closedAddr || typeof closedAddr === 'string') {
      throw new Error('Expected TCP port');
    }
    const unusedPort = closedAddr.port;
    await new Promise<void>((resolve, reject) =>
      closedServer.close((err) => (err ? reject(err) : resolve())),
    );

    const failingApp = buildServer({
      config: parseEnv({
        LOG_LEVEL: 'silent',
        DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${unusedPort}/game_board_arena`,
      }),
    });

    await expect(failingApp.ready()).rejects.toThrow();
    await failingApp.close();
  });
});
