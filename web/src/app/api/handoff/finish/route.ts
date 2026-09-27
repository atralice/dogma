import { NextResponse, type NextRequest } from 'next/server';
import { encode } from 'next-auth/jwt';
import { requireAllowedUser } from '@/lib/allowlist';
import { isAppMode } from '@/lib/github-app';
import { redeemHandoffCode } from '@/lib/handoff';

const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // NextAuth's default

/** Preview: redeem a code from production and start this deploy's own NextAuth session. */
export async function GET(req: NextRequest) {
  const ownOrigin = new URL(process.env.NEXTAUTH_URL ?? req.nextUrl.origin).origin;

  // Previews have no user GitHub token, so they read repos through the GitHub App only.
  if (!isAppMode()) {
    return new Response('Preview sign-in needs GITHUB_AUTH_MODE=app', { status: 400 });
  }

  let user;
  try {
    user = await redeemHandoffCode(req.nextUrl.searchParams.get('code') ?? '', ownOrigin);
    requireAllowedUser(user.login);
  } catch (err) {
    console.warn(`Preview sign-in rejected: ${(err as Error).message}`);
    return new Response('Sign-in link is invalid, expired or already used. Sign in again.', { status: 400 });
  }

  const secure = ownOrigin.startsWith('https:');
  const session = await encode({
    token: { sub: user.login, login: user.login, name: user.name },
    secret: process.env.NEXTAUTH_SECRET!,
    maxAge: SESSION_MAX_AGE,
  });
  const res = NextResponse.redirect(new URL('/', ownOrigin));
  res.cookies.set(`${secure ? '__Secure-' : ''}next-auth.session-token`, session, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
