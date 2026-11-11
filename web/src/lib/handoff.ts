import { randomUUID } from 'crypto';
import { SignJWT, jwtVerify } from 'jose';

// Preview sign-in. The GitHub OAuth App has one callback URL (production), so previews can't
// run OAuth themselves. Production signs the user in, then sends a 60-second, single-use code
// addressed to one allowlisted preview origin; the preview verifies it and starts its own session.

const TTL_SECONDS = 60;

function secret(): Uint8Array {
  const value = process.env.HANDOFF_SECRET;
  if (!value) throw new Error('HANDOFF_SECRET not configured');
  return new TextEncoder().encode(value);
}

/** The production origin that runs OAuth, when this deploy is a preview; otherwise null. */
export function authHostFor(ownOrigin: string | undefined): string | null {
  const authBase = process.env.AUTH_BASE_URL;
  if (!authBase || !ownOrigin) return null;
  const authOrigin = new URL(authBase).origin;
  return authOrigin === new URL(ownOrigin).origin ? null : authOrigin;
}

/**
 * True when `origin` may receive a handoff code: https (or http on localhost), no path, and a host
 * matching PREVIEW_RETURN_ALLOWLIST. Patterns are hosts where `*` matches within one label,
 * e.g. `web-appmap-pr-*.up.railway.app`. Patterns with a bare `*` label, like `*.up.railway.app`, are ignored.
 */
export function isAllowedPreviewOrigin(origin: string, allowlist = process.env.PREVIEW_RETURN_ALLOWLIST): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.origin !== origin) return false;
  const local = url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return false;

  return (allowlist ?? '')
    .split(',')
    .map(p => p.trim().toLowerCase())
    .filter(Boolean)
    // A bare `*` label (`*.up.railway.app`) would admit every app on a shared domain; ignore it.
    .filter(pattern => !pattern.split('.').includes('*'))
    .some(pattern => {
      const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+')}$`);
      return re.test(url.host);
    });
}

export interface HandoffUser {
  login: string;
  name?: string | null;
}

/** Production side: a code only `previewOrigin` accepts, valid for 60 seconds. */
export async function createHandoffCode(user: HandoffUser, previewOrigin: string): Promise<string> {
  if (!isAllowedPreviewOrigin(previewOrigin)) throw new Error(`Preview origin not allowed: ${previewOrigin}`);
  return new SignJWT({ login: user.login, name: user.name ?? null })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(previewOrigin)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(secret());
}

// ponytail: in-memory replay guard, correct for one replica per preview; use a shared store if previews scale out.
const usedCodes = new Map<string, number>();

/**
 * Preview side: the user in a code addressed to `ownOrigin`. Throws if forged, expired, misaddressed or reused.
 * Only a preview takes a code: the auth host signs codes and never takes one (D-77).
 */
export async function redeemHandoffCode(code: string, ownOrigin: string): Promise<HandoffUser> {
  if (!authHostFor(ownOrigin)) throw new Error('This deploy is the auth host: it takes no handoff code');
  const { payload } = await jwtVerify(code, secret(), { audience: ownOrigin, algorithms: ['HS256'] });
  if (!payload.jti || typeof payload.login !== 'string') throw new Error('Invalid handoff code');

  const now = Date.now();
  for (const [jti, expiresAt] of usedCodes) if (expiresAt < now) usedCodes.delete(jti);
  if (usedCodes.has(payload.jti)) throw new Error('Handoff code already used');
  usedCodes.set(payload.jti, (payload.exp ?? 0) * 1000);

  return { login: payload.login, name: typeof payload.name === 'string' ? payload.name : null };
}
