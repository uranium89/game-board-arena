import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { buildServer } from './app.js';
import { loadConfig } from './config.js';

let readyAppPromise: Promise<FastifyInstance> | null = null;

async function initializeVercelApp(): Promise<FastifyInstance> {
  const config = loadConfig();
  const app = buildServer({ config });
  await app.ready();
  return app;
}

export function getVercelApp(): Promise<FastifyInstance> {
  if (!readyAppPromise) {
    readyAppPromise = initializeVercelApp();
  }
  return readyAppPromise;
}

export function resetVercelAppCache(): void {
  readyAppPromise = null;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getVercelApp();
  app.server.emit('request', req, res);
}
