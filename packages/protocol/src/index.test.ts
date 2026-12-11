import { describe, expect, it } from 'vitest';
import { getProtocolVersion, PROTOCOL_VERSION } from './index.js';

describe('@game-board-arena/protocol', () => {
  it('returns the current protocol version', () => {
    expect(getProtocolVersion()).toBe(PROTOCOL_VERSION);
    expect(getProtocolVersion()).toBe(1);
  });
});
