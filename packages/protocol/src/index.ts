export const PROTOCOL_VERSION = 1 as const;

export function getProtocolVersion(): number {
  return PROTOCOL_VERSION;
}
