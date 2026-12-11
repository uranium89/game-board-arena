import { getEngineInfo } from '@game-board-arena/game-engine';

export function getAiInfo(): { engineProtocolVersion: number } {
  return { engineProtocolVersion: getEngineInfo().protocolVersion };
}
