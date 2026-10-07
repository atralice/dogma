'use server';

import { headers } from 'next/headers';
import { personName } from '@appmap/core';
import { requireGitHubRepoToken, requireUser } from './auth';
import { isAppMode } from './github-app';
import { defaultBranchOf, loadMapAt } from './map-service';
import { tryDb } from './db/client';
import { createInvite, INVITE_DAYS } from './invites';
import { signedInPerson } from './signed-in-person';

export type InviteResult = { ok: true; url: string; name: string; days: number } | { ok: false; error: string };

/**
 * The developer invites the stakeholder, who has no GitHub account, to this repo (#93, D-93-3). Returns a one-time sign-in
 * link to send to her. Only the developer of the default branch's map can invite, and only the stakeholder.
 */
export async function inviteStakeholder(owner: string, repo: string): Promise<InviteResult> {
  const token = await requireGitHubRepoToken(owner, repo);
  const { token: user } = await requireUser();
  if (!isAppMode()) return { ok: false, error: 'Invitations need the AppMap GitHub App. This deployment does not use the App.' };
  const db = await tryDb();
  if (!db) return { ok: false, error: 'Invitations need the AppMap database.' };
  const { map } = await loadMapAt(owner, repo, token, await defaultBranchOf(owner, repo, token), null);
  const me = signedInPerson(map, user);
  const { developer, stakeholder } = map.control;
  if (!me || me.id !== developer) return { ok: false, error: `Only ${personName(map, developer)}, the developer, can invite people.` };
  if (!stakeholder) return { ok: false, error: 'This app has no stakeholder yet. Add one to .map/control.yaml first.' };
  const code = await createInvite(db, `${owner}/${repo}`, stakeholder, user!.login!);
  const h = await headers();
  const origin = process.env.NEXTAUTH_URL ? new URL(process.env.NEXTAUTH_URL).origin : `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  return { ok: true, url: `${origin}/auth/signin?invite=${encodeURIComponent(code)}`, name: personName(map, stakeholder), days: INVITE_DAYS };
}
