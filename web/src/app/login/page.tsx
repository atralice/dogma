import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export default async function LoginPage({ searchParams }: { searchParams: { returnTo?: string } }) {
  const session = await getServerSession(authOptions);

  if (session) {
    // Already authenticated
    if (searchParams.returnTo) {
      // Preview handoff scenario - redirect to auth host with returnTo
      const authHost = process.env.AUTH_HOST_URL || process.env.NEXTAUTH_URL || '';
      if (authHost && searchParams.returnTo !== authHost) {
        redirect(`${authHost}/login?returnTo=${encodeURIComponent(searchParams.returnTo)}`);
      }
    }
    redirect('/');
  }

  // Trigger OAuth flow
  redirect('/api/auth/signin');
}
