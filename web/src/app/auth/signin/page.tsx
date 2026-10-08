import { authHostFor } from '@/lib/handoff';
import { SignInCard } from './SignInCard';

export default async function SignIn({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; invite?: string; error?: string; ended?: string }> }) {
  const { callbackUrl, invite, error, ended } = await searchParams;
  const ownUrl = process.env.NEXTAUTH_URL;
  const authHost = authHostFor(ownUrl);
  // An invitation signs in here, on this deployment: its database holds the invitation.
  const handoffUrl = !invite && authHost && ownUrl ? `${authHost}/api/handoff?returnTo=${encodeURIComponent(new URL(ownUrl).origin)}` : null;
  const notice =
    error === 'CredentialsSignin' ? 'This invitation link does not work. It works once, for 7 days. Ask the developer for a new one.'
    : ended ? 'Your sign-in ended. Ask the developer for a new invitation link.'
    : null;
  return <SignInCard callbackUrl={callbackUrl ?? '/'} handoffUrl={handoffUrl} invite={invite ?? null} notice={notice} />;
}
