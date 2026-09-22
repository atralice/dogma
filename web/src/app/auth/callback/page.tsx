import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { authOptions } from '@/lib/auth';
import { createHandoffCode, isAllowedReturnHost } from '@/lib/auth-handoff';
import { cookies } from 'next/headers';

export default async function AuthCallbackPage() {
  const session = await getServerSession(authOptions);
  
  if (!session) {
    redirect('/login');
  }

  const cookieStore = await cookies();
  const returnTo = cookieStore.get('oauth-returnTo')?.value;

  if (returnTo && isAllowedReturnHost(returnTo)) {
    const token = await getToken({ req: { cookies: cookieStore } as any });
    const userId = token?.sub || token?.userId as string;
    
    if (userId) {
      cookieStore.delete('oauth-returnTo');
      
      const handoffCode = await createHandoffCode(userId, returnTo);
      redirect(`${returnTo}/api/auth/handoff?code=${handoffCode}`);
    }
  }

  redirect('/');
}
