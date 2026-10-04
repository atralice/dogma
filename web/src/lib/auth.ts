import 'server-only';
import { getServerSession, type NextAuthOptions } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import GitHubProvider from 'next-auth/providers/github';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { canUserRead, createAppInstallationToken, isAppMode, isRepoInInstallation } from './github-app';

// Any GitHub account can sign in. Each repo is open only to the logins that can read it on GitHub (D-21).
export const authOptions: NextAuthOptions = {
  providers: [
    GitHubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      authorization: { params: { scope: isAppMode() ? 'read:user' : 'repo read:user' } },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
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
 */
export const requireRepoToken = cache(async (owner: string, repo: string): Promise<string> => {
  const { token } = await requireUser();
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
