import 'server-only';
import { getServerSession, type NextAuthOptions } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import GitHubProvider from 'next-auth/providers/github';
import CredentialsProvider from 'next-auth/providers/credentials';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { canUserRead, createAppInstallationToken, isAppMode, isRepoInInstallation } from './github-app';
import { github, json, repoPath } from './github';
import { tryDb } from './db/client';
import { invitedAccess, isInvitedPersonActive, isInvitedRepo, redeemInvite, type InvitedIdentity } from './invites';

// Any GitHub account can sign in. Each repo is open only to the logins that can read it on GitHub (D-29).
// A person with no GitHub account signs in with a one-time invitation link from the developer (#93, D-93-2).
export const authOptions: NextAuthOptions = {
  providers: [
    GitHubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      authorization: { params: { scope: isAppMode() ? 'read:user' : 'repo read:user' } },
    }),
    CredentialsProvider({
      id: 'invite',
      name: 'Invitation',
      credentials: { code: { label: 'Invitation code', type: 'text' } },
      async authorize(credentials) {
        const db = await tryDb();
        const invited = db && credentials?.code ? await redeemInvite(db, credentials.code) : null;
        return invited ? { id: `invite:${invited.userId}`, name: invited.personId, invited } : null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile, user }) {
      if (account?.provider === 'invite') {
        token.invited = (user as { invited?: InvitedIdentity }).invited;
        return token;
      }
      if (account) token.accessToken = account.access_token;
      if (profile) token.login = (profile as any).login;
      return token;
    },
    // The session keeps its defaults; the GitHub token stays in the JWT, never sent to the client.
  },
  pages: { signIn: '/auth/signin' },
  secret: process.env.NEXTAUTH_SECRET,
};

/**
 * The signed-in user's session and JWT. Without a session, redirects to sign-in and then back to
 * `returnPath` (a same-origin path), else to the page that was asked for (`proxy.ts`).
 * Cached per request: pages and `requireRepoToken` both call it, and it should decode the session once.
 */
export const requireUser = cache(async (returnPath?: string) => {
  const session = await getServerSession(authOptions);
  if (!session) {
    const path = returnPath ?? (await headers()).get('x-pathname');
    redirect(path ? `/auth/signin?callbackUrl=${encodeURIComponent(path)}` : '/auth/signin');
  }
  const token = await getToken({ req: { cookies: await cookies() } as any, secret: process.env.NEXTAUTH_SECRET });
  return { session, token };
});

/**
 * A token that can read `owner/repo`: the App installation's, or the user's OAuth token. In App mode the
 * signed-in login must also be able to read the repo on GitHub; if not, the page is a 404, as on GitHub.
 * In OAuth mode GitHub checks the user's own token. Cached per request: a page and its loaders share one check.
 * `invitedAction`: a server action that an invited person may run (#93). Every other action refuses them.
 */
export const requireRepoToken = cache(async (owner: string, repo: string, invitedAction = false): Promise<string> => {
  const { token } = await requireUser();
  if (token?.invited) return invitedRepoToken(token.invited, owner, repo, invitedAction);
  if (isAppMode()) {
    // A 404 like a repo the login cannot read, so a visitor cannot tell which private repos have the App.
    if (!(await isRepoInInstallation(owner, repo))) {
      console.warn(`Repository ${owner}/${repo} is not in the GitHub App installation`);
      notFound();
    }
    const repoToken = await createAppInstallationToken(owner, repo);
    if (!token?.login || !(await canUserRead(owner, repo, token.login, repoToken))) notFound();
    return repoToken;
  }
  if (!token?.accessToken) redirect('/auth/signin');
  return token.accessToken;
});

/** True when `owner/repo` is public on GitHub. D-29: a public repository is open to all persons. */
async function isPublic(owner: string, repo: string, repoToken: string): Promise<boolean> {
  return !(await json<{ private: boolean }>(await github(repoPath(owner, repo), repoToken), 'Failed to get repo info')).private;
}

/**
 * A token for a person with no GitHub account (#93): the App installation's, for the one repo of the invitation only,
 * and only on the overseer view. A private repo stays closed to them until D-93-1 is answered (D-29).
 */
async function invitedRepoToken(invited: InvitedIdentity, owner: string, repo: string, actionAllowed: boolean): Promise<string> {
  const h = await headers();
  const appMode = isAppMode();
  const sameRepo = isInvitedRepo(invited, owner, repo);
  const db = await tryDb();
  const active = !!db && (await isInvitedPersonActive(db, invited));
  const inInstallation = appMode && sameRepo && (await isRepoInInstallation(owner, repo));
  const repoToken = inInstallation ? await createAppInstallationToken(owner, repo) : '';
  const access = invitedAccess({
    appMode,
    sameRepo,
    active,
    inInstallation,
    isPublic: inInstallation && active ? await isPublic(owner, repo, repoToken) : false,
    owner,
    repo,
    path: h.get('x-pathname') ?? '',
    // Next sends this header with every server action, and runs no action without it.
    action: h.has('next-action'),
    actionAllowed,
  });
  if (access.kind === 'not-found') notFound();
  if (access.kind === 'signed-out') redirect('/auth/signin?ended=1');
  if (access.kind === 'private') redirect('/auth/waiting');
  if (access.kind === 'redirect') redirect(access.to);
  return repoToken;
}

/** `requireRepoToken` for the developer's tools (names import, ticket picks, local checks): never an invited person. */
export async function requireGitHubRepoToken(owner: string, repo: string): Promise<string> {
  const { token } = await requireUser();
  if (token?.invited) notFound();
  return requireRepoToken(owner, repo);
}
