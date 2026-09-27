import { authHostFor } from '@/lib/handoff';
import { SignInCard } from './SignInCard';

export default async function SignIn({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string }> }) {
  const { callbackUrl, error } = await searchParams;
  const ownUrl = process.env.NEXTAUTH_URL;
  const authHost = authHostFor(ownUrl);
  const handoffUrl = authHost && ownUrl ? `${authHost}/api/handoff?returnTo=${encodeURIComponent(new URL(ownUrl).origin)}` : null;
  return <SignInCard callbackUrl={callbackUrl ?? '/'} handoffUrl={handoffUrl} accessDenied={error === 'AccessDenied'} />;
}
