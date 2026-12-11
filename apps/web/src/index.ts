import { getAiInfo } from '@game-board-arena/game-ai';
import { getEngineInfo } from '@game-board-arena/game-engine';
import { getProtocolVersion } from '@game-board-arena/protocol';

export function getWebBootstrapInfo(): {
  protocolVersion: number;
  engineProtocolVersion: number;
  aiEngineProtocolVersion: number;
} {
  return {
    protocolVersion: getProtocolVersion(),
    engineProtocolVersion: getEngineInfo().protocolVersion,
    aiEngineProtocolVersion: getAiInfo().engineProtocolVersion,
  };
}
