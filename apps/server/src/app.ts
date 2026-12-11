import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { getProtocolVersion } from '@game-board-arena/protocol';
import { loadConfig, type ServerConfig } from './config.js';
import {
  createDatabaseClient,
  verifyDatabaseConnection,
  type DatabaseConnection,
} from './db/client.js';
import { registerRealtime, type RealtimeOptions } from './realtime/gateway.js';

export interface HealthResponse {
  status: 'ok';
  version: string;
}

export interface BuildServerOptions {
  config?: ServerConfig;
  logger?: FastifyServerOptions['logger'];
  verifyDatabase?: (databaseUrl: string) => Promise<void>;
  realtime?: RealtimeOptions;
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

  let dbConnection: DatabaseConnection | null = null;

  app.addHook('onReady', async () => {
    if (!config.DATABASE_URL) {
      app.log.warn('DATABASE_URL is not configured; skipping database connectivity check');
      return;
    }

    if (options.verifyDatabase) {
      await options.verifyDatabase(config.DATABASE_URL);
      app.log.info('Database connectivity verified');
      return;
    }

    dbConnection = createDatabaseClient(config.DATABASE_URL);
    try {
      await verifyDatabaseConnection(dbConnection.pool);
    } catch (error) {
      await dbConnection.pool.end().catch(() => undefined);
      dbConnection = null;
      throw error;
    }
    app.log.info('Database connectivity verified');
  });

  app.addHook('onClose', async () => {
    if (dbConnection) {
      await dbConnection.pool.end();
      dbConnection = null;
    }
  });

  const healthHandler = async (): Promise<HealthResponse> => ({
    status: 'ok',
    version: config.APP_VERSION,
  });

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  registerRealtime(app, config, options.realtime);

  return app;
}
