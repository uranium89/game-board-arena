import { getProtocolVersion } from '@game-board-arena/protocol';

export function getServerStatus(): { service: string; protocolVersion: number } {
  return {
    service: 'server',
    protocolVersion: getProtocolVersion(),
  };
}
