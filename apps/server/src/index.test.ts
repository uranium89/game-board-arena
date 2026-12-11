import { describe, expect, it } from 'vitest';
import { getServerStatus } from './index.js';

describe('server', () => {
  it('returns status with protocol version', () => {
    expect(getServerStatus()).toEqual({
      service: 'server',
      protocolVersion: 1,
    });
  });
});
