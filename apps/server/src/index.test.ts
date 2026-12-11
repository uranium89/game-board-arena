import { describe, expect, it } from 'vitest';
import { ConfigValidationError, getServerStatus, parseEnv } from './index.js';

describe('server config and status', () => {
  it('returns status with protocol version', () => {
    expect(getServerStatus()).toEqual({
      service: 'server',
      protocolVersion: 1,
    });
  });

  it('parses defaults when env vars are omitted', () => {
    expect(parseEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      HOST: '0.0.0.0',
      LOG_LEVEL: 'info',
      APP_VERSION: '0.2.0',
      DATABASE_URL: undefined,
      GUEST_TOKEN_SECRET: 'development-only-guest-secret-change-me',
      GUEST_TOKEN_TTL_SECONDS: 86_400,
      WS_MAX_MESSAGE_BYTES: 65_536,
      WS_HEARTBEAT_MS: 30_000,
    });
  });

  it('accepts valid postgres DATABASE_URL values', () => {
    const config = parseEnv({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/game_board_arena',
    });
    expect(config.DATABASE_URL).toBe(
      'postgresql://postgres:postgres@localhost:5432/game_board_arena',
    );
  });

  it('fails fast with a readable ConfigValidationError on invalid env or DATABASE_URL', () => {
    expect(() =>
      parseEnv({
        PORT: 'not-a-port',
        LOG_LEVEL: 'verbose',
        NODE_ENV: 'staging',
      }),
    ).toThrow(ConfigValidationError);

    try {
      parseEnv({ PORT: '70000', HOST: '', DATABASE_URL: 'mysql://localhost/db' });
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigValidationError);
      const message = (error as Error).message;
      expect(message).toContain('Invalid server environment configuration:');
      expect(message).toContain('PORT');
      expect(message).toContain('HOST');
      expect(message).toContain('DATABASE_URL');
    }
  });
});
