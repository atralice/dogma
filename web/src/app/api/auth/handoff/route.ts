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
    const { accessToken, returnTo } = await verifyHandoffCode(code);

    // Create a session token for this preview host
    const secret = new TextEncoder().encode(process.env.NEXTAUTH_SECRET || '');
    const sessionToken = await new SignJWT({ accessToken })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(secret);

    // Set httpOnly session cookie
    const response = NextResponse.redirect(returnTo);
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
      { error: 'Invalid or expired handoff code' },
      { status: 400 }
    );
  }
}
