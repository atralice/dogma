import { SignJWT, jwtVerify } from 'jose';

const HANDOFF_SECRET = new TextEncoder().encode(
  process.env.HANDOFF_SECRET || process.env.NEXTAUTH_SECRET || 'fallback-secret-change-me'
);

const HANDOFF_TTL = 60; // ≤60 seconds

// Parse allowlist: *.up.railway.app,localhost:3000
const PREVIEW_RETURN_ALLOWLIST = (
  process.env.PREVIEW_RETURN_ALLOWLIST || '*.up.railway.app,localhost:3000'
).split(',').map(p => p.trim()).filter(Boolean);

export function isAllowedReturnHost(returnTo: string): boolean {
  try {
    const url = new URL(returnTo);
    const host = url.host;
    
    return PREVIEW_RETURN_ALLOWLIST.some(pattern => {
      if (pattern.startsWith('*.')) {
        const suffix = pattern.substring(1); // Remove *
        return host.endsWith(suffix) || host === suffix.substring(1);
      }
      return host === pattern;
    });
  } catch {
    return false;
  }
}

export async function createHandoffCode(userId: string, returnTo: string): Promise<string> {
  if (!isAllowedReturnHost(returnTo)) {
    throw new Error('Invalid return host - not in allowlist');
  }

  const now = Math.floor(Date.now() / 1000);
  
  // One-time handoff: user id + exp (TTL ≤60s)
  return await new SignJWT({ sub: userId, returnTo })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + HANDOFF_TTL)
    .sign(HANDOFF_SECRET);
}

export async function verifyHandoffCode(code: string): Promise<{ userId: string; returnTo: string }> {
  try {
    const { payload } = await jwtVerify(code, HANDOFF_SECRET);
    
    if (!payload.sub || !payload.returnTo) {
      throw new Error('Invalid handoff payload');
    }

    return {
      userId: payload.sub as string,
      returnTo: payload.returnTo as string,
    };
  } catch (error) {
    throw new Error('Invalid or expired handoff code (TTL ≤60s)');
  }
}
