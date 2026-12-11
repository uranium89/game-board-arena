import { getProtocolVersion } from '@game-board-arena/protocol';

export function getEngineInfo(): { protocolVersion: number } {
  return { protocolVersion: getProtocolVersion() };
}
