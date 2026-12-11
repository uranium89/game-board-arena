import { describe, expect, it } from 'vitest';
import {
  CLIENT_MESSAGE_TYPES,
  MAX_MESSAGE_LENGTH,
  PROTOCOL_VERSION,
  SERVER_MESSAGE_TYPES,
  getProtocolVersion,
  parseClientMessage,
  parseServerMessage,
} from './index.js';

describe('@game-board-arena/protocol', () => {
  it('returns the current protocol version', () => {
    expect(getProtocolVersion()).toBe(PROTOCOL_VERSION);
    expect(getProtocolVersion()).toBe(1);
  });

  it('exposes every supported message type', () => {
    expect(CLIENT_MESSAGE_TYPES).toContain('createRoom');
    expect(CLIENT_MESSAGE_TYPES).toContain('move');
    expect(CLIENT_MESSAGE_TYPES).toContain('joinQueue');
    expect(SERVER_MESSAGE_TYPES).toContain('welcome');
    expect(SERVER_MESSAGE_TYPES).toContain('stateUpdate');
    expect(SERVER_MESSAGE_TYPES).toContain('moveRejected');
  });

  it('parses a valid client message with defaults and normalized room codes', () => {
    const result = parseClientMessage({
      v: 1,
      type: 'createRoom',
      gameId: 'tic-tac-toe',
      reqId: 'req-1',
    });

    expect(result.ok).toBe(true);
    if (result.ok && result.value.type === 'createRoom') {
      expect(result.value.reqId).toBe('req-1');
      expect(result.value.visibility).toBe('public');
    }

    const joined = parseClientMessage({
      v: 1,
      type: 'joinRoom',
      code: 'abc123',
    });
    expect(joined.ok).toBe(true);
    if (joined.ok && joined.value.type === 'joinRoom') {
      expect(joined.value.code).toBe('ABC123');
    }
  });

  it('parses valid server messages', () => {
    const result = parseServerMessage({
      v: 1,
      type: 'welcome',
      playerId: 'player-1',
      displayName: 'Guest Falcon',
      token: 'token',
      reconnect: false,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.type).toBe('welcome');
    }
  });

  it('rejects unsupported versions, unknown types, and invalid payloads with typed errors', () => {
    const version = parseClientMessage({ v: 2, type: 'ping' });
    expect(version.ok).toBe(false);
    if (!version.ok) {
      expect(version.error.code).toBe('UNSUPPORTED_VERSION');
    }

    const unknown = parseClientMessage({ v: 1, type: 'explode' });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.error.code).toBe('UNKNOWN_TYPE');
    }

    const invalid = parseClientMessage({ v: 1, type: 'move', code: 'nope' });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe('INVALID_MESSAGE');
      expect(invalid.error.issues?.length).toBeGreaterThan(0);
    }

    const malformed = parseClientMessage('{not json');
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.error.code).toBe('INVALID_MESSAGE');
    }
  });

  it('rejects oversized payloads before parsing', () => {
    const oversized = `{"v":1,"type":"ping","padding":"${'x'.repeat(MAX_MESSAGE_LENGTH)}"}`;
    const result = parseClientMessage(oversized);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('OVERSIZED');
    }
  });

  it('never throws on malformed or fuzzed payloads', () => {
    const seeds: unknown[] = [
      null,
      undefined,
      0,
      true,
      [],
      {},
      '',
      'null',
      '[]',
      '{"v":1}',
      '{"v":1,"type":null}',
      '{"v":"1","type":"ping"}',
      '{"v":1,"type":"move","code":"ABC123","move":{"cell":"x"}}',
      '{"v":1,"type":"respondDraw","code":"ABC123"}',
      '{"v":1,"type":"emote","code":"ABC123","emote":"hack"}',
      { v: 1, type: 'ping', reqId: 'x'.repeat(1000) },
      { v: 1, type: 'joinRoom', code: '!!!!!!' },
    ];

    for (let index = 0; index < 250; index += 1) {
      const length = 1 + (index % 128);
      seeds.push(
        Array.from({ length }, (_, offset) =>
          String.fromCharCode((index * 31 + offset * 17) % 128),
        ).join(''),
      );
    }

    for (const seed of seeds) {
      expect(() => parseClientMessage(seed)).not.toThrow();
      expect(() => parseServerMessage(seed)).not.toThrow();
    }
  });
});
