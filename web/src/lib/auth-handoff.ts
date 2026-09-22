import { SignJWT, jwtVerify } from 'jose';

const HANDOFF_SECRET = new TextEncoder().encode(
  process.env.NEXTAUTH_SECRET || 'fallback-secret-change-me'
);

const HANDOFF_TTL = 60; // 60 seconds

const ALLOWED_RETURN_HOSTS = [
  'localhost:3000',
  '.railway.app', // Railway preview pattern
  process.env.ALLOWED_PREVIEW_HOST || '',
].filter(Boolean);

export function isAllowedReturnHost(returnTo: string): boolean {
  try {
    const url = new URL(returnTo);
    const host = url.host;
    
    return ALLOWED_RETURN_HOSTS.some(pattern => {
      if (pattern.startsWith('.')) {
        return host.endsWith(pattern) || host === pattern.substring(1);
      }
      return host === pattern;
    });
  } catch {
    return false;
  }
}

export async function createHandoffCode(accessToken: string, returnTo: string): Promise<string> {
  if (!isAllowedReturnHost(returnTo)) {
    throw new Error('Invalid return host');
  }

  const now = Math.floor(Date.now() / 1000);
  
  return await new SignJWT({ accessToken, returnTo })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + HANDOFF_TTL)
    .sign(HANDOFF_SECRET);
}

export async function verifyHandoffCode(code: string): Promise<{ accessToken: string; returnTo: string }> {
  try {
    const { payload } = await jwtVerify(code, HANDOFF_SECRET);
    
    if (!payload.accessToken || !payload.returnTo) {
      throw new Error('Invalid handoff payload');
    }

    return {
      accessToken: payload.accessToken as string,
      returnTo: payload.returnTo as string,
    };
  } catch (error) {
    throw new Error('Invalid or expired handoff code');
  }
}
