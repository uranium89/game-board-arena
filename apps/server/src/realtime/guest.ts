import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

/** Identity carried by a signed guest token. */
export interface GuestIdentity {
  readonly playerId: string;
  readonly displayName: string;
  /** Unix epoch milliseconds when the identity was first issued. */
  readonly issuedAt: number;
}

/** A guest identity together with its signed bearer token. */
export interface GuestSession extends GuestIdentity {
  readonly token: string;
}

/** Issues and verifies signed guest sessions. */
export interface GuestSessionService {
  /** Creates a new guest identity and token. */
  create(): GuestSession;
  /** Re-issues a token for an existing identity after a reconnect. */
  refresh(identity: GuestIdentity): GuestSession;
  /** Verifies a token, returning `null` for invalid, tampered, or expired tokens. */
  verify(token: string): GuestIdentity | null;
}

export interface GuestSessionServiceOptions {
  readonly secret: string;
  readonly ttlMs?: number;
  readonly now?: () => number;
  readonly createId?: () => string;
  readonly pickDisplayName?: () => string;
}

const ADJECTIVES = [
  'Brave',
  'Clever',
  'Cosmic',
  'Daring',
  'Electric',
  'Fuzzy',
  'Golden',
  'Lucky',
  'Mighty',
  'Neon',
  'Quiet',
  'Rapid',
  'Silver',
  'Turbo',
  'Velvet',
  'Wild',
] as const;

const ANIMALS = [
  'Badger',
  'Comet',
  'Dragon',
  'Falcon',
  'Gecko',
  'Heron',
  'Jaguar',
  'Koi',
  'Lynx',
  'Manta',
  'Otter',
  'Panda',
  'Raven',
  'Tiger',
  'Wolf',
  'Yak',
] as const;

/** Generates a friendly, non-identifying display name for a guest. */
export function generateGuestDisplayName(): string {
  const adjective = ADJECTIVES[randomInt(ADJECTIVES.length)] ?? 'Guest';
  const animal = ANIMALS[randomInt(ANIMALS.length)] ?? 'Player';
  const suffix = randomInt(10, 100);
  return `${adjective} ${animal} ${suffix}`;
}

function isIdentity(value: unknown): value is GuestIdentity {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<GuestIdentity>;
  return (
    typeof candidate.playerId === 'string' &&
    candidate.playerId.length > 0 &&
    typeof candidate.displayName === 'string' &&
    candidate.displayName.length > 0 &&
    typeof candidate.issuedAt === 'number' &&
    Number.isFinite(candidate.issuedAt)
  );
}

function sign(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

/**
 * Creates a stateless, HMAC-signed guest session service.
 *
 * Tokens contain no secrets and are safe to send back to the browser. The
 * signature prevents a client from claiming another player's id or display
 * name, and the issue time enforces the configured lifetime.
 */
export function createGuestSessionService(
  options: GuestSessionServiceOptions,
): GuestSessionService {
  if (options.secret.length < 16) {
    throw new Error('Guest token secret must be at least 16 characters');
  }
  const secret = options.secret;
  const ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
  const now = options.now ?? Date.now;
  const createId = options.createId ?? randomUUID;
  const pickDisplayName = options.pickDisplayName ?? generateGuestDisplayName;

  const encode = (identity: GuestIdentity): string => {
    const payload = Buffer.from(
      JSON.stringify({
        pid: identity.playerId,
        dn: identity.displayName,
        iat: identity.issuedAt,
      }),
      'utf8',
    ).toString('base64url');
    return `v1.${payload}.${sign(secret, payload)}`;
  };

  const create = (): GuestSession => {
    const identity: GuestIdentity = {
      playerId: createId(),
      displayName: pickDisplayName(),
      issuedAt: now(),
    };
    return { ...identity, token: encode(identity) };
  };

  return {
    create,

    refresh(identity) {
      return { ...identity, token: encode(identity) };
    },

    verify(token) {
      try {
        if (typeof token !== 'string' || token.length === 0 || token.length > 4096) {
          return null;
        }
        const parts = token.split('.');
        if (parts.length !== 3 || parts[0] !== 'v1') {
          return null;
        }
        const payload = parts[1] ?? '';
        const signature = parts[2] ?? '';
        const expected = sign(secret, payload);
        const providedBuffer = Buffer.from(signature);
        const expectedBuffer = Buffer.from(expected);
        if (
          providedBuffer.length !== expectedBuffer.length ||
          !timingSafeEqual(providedBuffer, expectedBuffer)
        ) {
          return null;
        }

        const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
          pid?: unknown;
          dn?: unknown;
          iat?: unknown;
        };
        const identity: GuestIdentity = {
          playerId: typeof parsed.pid === 'string' ? parsed.pid : '',
          displayName: typeof parsed.dn === 'string' ? parsed.dn : '',
          issuedAt: typeof parsed.iat === 'number' ? parsed.iat : 0,
        };
        if (!isIdentity(identity)) {
          return null;
        }
        if (now() - identity.issuedAt > ttlMs) {
          return null;
        }
        return identity;
      } catch {
        return null;
      }
    },
  };
}
