import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { authOptions } from '@/lib/auth';
import { createHandoffCode, isAllowedReturnHost } from '@/lib/auth-handoff';
import { cookies } from 'next/headers';

export default async function LoginPage({ searchParams }: { searchParams: { returnTo?: string } }) {
  const session = await getServerSession(authOptions);
  const returnTo = searchParams.returnTo;

  const authBaseUrl = process.env.AUTH_BASE_URL || process.env.NEXTAUTH_URL || '';
  const isAuthHost = !returnTo || new URL(authBaseUrl).origin === new URL(returnTo).origin;

  if (session) {
    // Already authenticated - handle handoff if returnTo present
    if (returnTo && !isAuthHost && isAllowedReturnHost(returnTo)) {
      const token = await getToken({ req: { cookies: await cookies() } as any });
      const userId = token?.sub || token?.userId as string;
      
      if (userId) {
        const handoffCode = await createHandoffCode(userId, returnTo);
        redirect(`${returnTo}/api/auth/handoff?code=${handoffCode}`);
      }
    }
    redirect('/');
  }

  // Not authenticated
  if (returnTo && !isAuthHost) {
    // Preview trying to authenticate → redirect to auth-host
    redirect(`${authBaseUrl}/login?returnTo=${encodeURIComponent(returnTo)}`);
  }

  // Auth-host sign-in: store returnTo in cookie for post-OAuth
  if (returnTo) {
    const cookieStore = await cookies();
    cookieStore.set('oauth-returnTo', returnTo, { 
      httpOnly: true, 
      secure: process.env.NODE_ENV === 'production',
      maxAge: 600, // 10 minutes
      path: '/',
    });
  }

  // Trigger OAuth flow
  redirect('/api/auth/signin');
}
