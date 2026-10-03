import 'server-only';
import { getServerSession, type NextAuthOptions } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import GitHubProvider from 'next-auth/providers/github';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createAppInstallationToken, isAppMode, isRepoInInstallation } from './github-app';
import { requireAllowedUser } from './allowlist';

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
    async signIn({ profile }) {
      try {
        requireAllowedUser((profile as any)?.login);
        return true;
      } catch (err) {
        console.warn(`Sign-in denied: ${(err as Error).message}`);
        return false;
      }
    },
  },
  pages: { signIn: '/auth/signin' },
  secret: process.env.NEXTAUTH_SECRET,
};

/**
 * The signed-in, allowlisted user's session and JWT. Without a session, redirects to sign-in and
 * then back to `returnPath` (a same-origin path), else to the page that was asked for (`proxy.ts`).
 * Cached per request: pages and `requireRepoToken` both call it, and it should decode the session once.
 */
export const requireUser = cache(async (returnPath?: string) => {
  const session = await getServerSession(authOptions);
  if (!session) {
    const path = returnPath ?? (await headers()).get('x-pathname');
    redirect(path ? `/auth/signin?callbackUrl=${encodeURIComponent(path)}` : '/auth/signin');
  }
  const token = await getToken({ req: { cookies: await cookies() } as any, secret: process.env.NEXTAUTH_SECRET });
  try {
    requireAllowedUser(token?.login);
  } catch {
    // e.g. a session whose login was removed from ALLOWED_GITHUB_LOGINS: same page NextAuth shows on refusal.
    redirect('/auth/signin?error=AccessDenied');
  }
  return { session, token };
});

/** A token that can read `owner/repo`: the App installation's, or the user's OAuth token. */
export async function requireRepoToken(owner: string, repo: string): Promise<string> {
  const { token } = await requireUser();
  if (isAppMode()) {
    if (!(await isRepoInInstallation(owner, repo))) {
      throw new Error(`Repository ${owner}/${repo} is not in the GitHub App installation`);
    }
    return createAppInstallationToken(owner, repo);
  }
  if (!token?.accessToken) redirect('/auth/signin');
  return token.accessToken;
}
