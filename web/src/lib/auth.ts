import type { NextAuthOptions } from 'next-auth';
import GitHubProvider from 'next-auth/providers/github';
import { isAppMode } from './github-app';
import { parseAllowedLogins } from './allowlist';

const scope = isAppMode() ? 'read:user' : 'repo read:user';

export const authOptions: NextAuthOptions = {
  providers: [
    GitHubProvider({
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET!,
      authorization: {
        params: {
          scope,
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, user, profile }) {
      if (account) {
        token.accessToken = account.access_token;
      }
      if (user?.id) {
        token.userId = user.id;
      }
      if (profile) {
        token.login = (profile as any).login;
      }
      return token;
    },
    async session({ session }) {
      // Token stays in JWT only - never expose to client
      return session;
    },
    async signIn({ profile }) {
      const allowedLogins = parseAllowedLogins(process.env.ALLOWED_GITHUB_LOGINS);
      
      if (allowedLogins.length === 0) {
        console.error('ALLOWED_GITHUB_LOGINS not set - denying all sign-ins');
        return false;
      }

      const userLogin = ((profile as any)?.login || '').toLowerCase();
      const allowlist = allowedLogins.map(l => l.toLowerCase());
      
      if (!allowlist.includes(userLogin)) {
        console.warn(`Sign-in denied for ${userLogin} - not in ALLOWED_GITHUB_LOGINS`);
        return false;
      }

      return true;
    },
  },
  pages: {
    signIn: '/auth/signin',
  },
  secret: process.env.NEXTAUTH_SECRET,
};
