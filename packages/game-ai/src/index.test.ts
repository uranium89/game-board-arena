import { describe, expect, it } from 'vitest';
import { getAiInfo } from './index.js';

describe('@game-board-arena/game-ai', () => {
  it('exposes AI info referencing game-engine', () => {
    expect(getAiInfo()).toEqual({ engineProtocolVersion: 1 });
  });
});
