import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { getProtocolVersion } from '@game-board-arena/protocol';
import { loadConfig, type ServerConfig } from './config.js';

export interface HealthResponse {
  status: 'ok';
  version: string;
}

export interface BuildServerOptions {
  config?: ServerConfig;
  logger?: FastifyServerOptions['logger'];
}

export function getServerStatus(): { service: string; protocolVersion: number } {
  return {
    service: 'server',
    protocolVersion: getProtocolVersion(),
  };
}

export function buildServer(options: BuildServerOptions = {}): FastifyInstance {
  const config = options.config ?? loadConfig();
  const logger =
    options.logger !== undefined
      ? options.logger
      : {
          level: config.LOG_LEVEL,
        };

  const app = Fastify({
    logger,
  });

  const healthHandler = async (): Promise<HealthResponse> => ({
    status: 'ok',
    version: config.APP_VERSION,
  });

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  return app;
}
