import type { NextRequest } from 'next/server';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { createHandoffCode, isAllowedPreviewOrigin } from '@/lib/handoff';

/** Production: sign the user in (if needed), then hand them to the preview at `returnTo`. */
export async function GET(req: NextRequest) {
  const returnTo = req.nextUrl.searchParams.get('returnTo') ?? '';
  if (!isAllowedPreviewOrigin(returnTo)) {
    return new Response('Preview origin not allowed', { status: 400 });
  }

  const { session, token } = await requireUser(`${req.nextUrl.pathname}${req.nextUrl.search}`);
  const code = await createHandoffCode({ login: token!.login!, name: session.user?.name }, returnTo);
  redirect(`${returnTo}/api/handoff/finish?code=${encodeURIComponent(code)}`);
}
