import { describe, expect, it } from 'vitest';
import { getEngineInfo } from './index.js';

describe('@game-board-arena/game-engine', () => {
  it('exposes engine info referencing protocol', () => {
    expect(getEngineInfo()).toEqual({ protocolVersion: 1 });
  });
});
