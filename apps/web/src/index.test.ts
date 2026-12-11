import { describe, expect, it } from 'vitest';
import { getWebBootstrapInfo } from './index.js';

describe('web', () => {
  it('resolves cross-package workspace imports', () => {
    expect(getWebBootstrapInfo()).toEqual({
      protocolVersion: 1,
      engineProtocolVersion: 1,
      aiEngineProtocolVersion: 1,
    });
  });
});
