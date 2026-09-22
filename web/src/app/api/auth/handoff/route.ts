import { NextRequest, NextResponse } from 'next/server';
import { verifyHandoffCode } from '@/lib/auth-handoff';
import { SignJWT } from 'jose';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');

  if (!code) {
    return NextResponse.json({ error: 'Missing code' }, { status: 400 });
  }

  try {
    const { userId, returnTo } = await verifyHandoffCode(code);

    // Create a session token for this preview host (server-only)
    const secret = new TextEncoder().encode(process.env.NEXTAUTH_SECRET || '');
    const sessionToken = await new SignJWT({ 
      sub: userId,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7 days
    })
      .setProtectedHeader({ alg: 'HS256' })
      .sign(secret);

    // Redirect to preview origin root
    const returnUrl = new URL(returnTo);
    const response = NextResponse.redirect(`${returnUrl.origin}/`);
    
    // Set httpOnly session cookie (never exposed to client)
    response.cookies.set('next-auth.session-token', sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: '/',
    });

    return response;
  } catch (error) {
    return NextResponse.json(
      { error: 'Invalid or expired handoff code (TTL ≤60s)' },
      { status: 400 }
    );
  }
}
