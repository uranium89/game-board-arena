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
      APP_VERSION: '0.0.1',
    });
  });

  it('fails fast with a readable ConfigValidationError on invalid env', () => {
    expect(() =>
      parseEnv({
        PORT: 'not-a-port',
        LOG_LEVEL: 'verbose',
        NODE_ENV: 'staging',
      }),
    ).toThrow(ConfigValidationError);

    try {
      parseEnv({ PORT: '70000', HOST: '' });
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigValidationError);
      const message = (error as Error).message;
      expect(message).toContain('Invalid server environment configuration:');
      expect(message).toContain('PORT');
      expect(message).toContain('HOST');
    }
  });
});
