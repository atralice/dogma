import type { NextAuthOptions } from 'next-auth';
import GitHubProvider from 'next-auth/providers/github';
import { isAppMode } from './github-app';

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
    async jwt({ token, account, user }) {
      if (account) {
        token.accessToken = account.access_token;
      }
      if (user?.id) {
        token.userId = user.id;
      }
      return token;
    },
    async session({ session }) {
      // Token stays in JWT only - never expose to client
      return session;
    },
    async signIn({ user, profile, account }) {
      // Fail closed: ALLOWED_GITHUB_LOGINS must be set in app mode
      const allowedLogins = process.env.ALLOWED_GITHUB_LOGINS;
      
      if (!allowedLogins) {
        console.error('ALLOWED_GITHUB_LOGINS not set - denying all sign-ins');
        return false;
      }

      const allowlist = allowedLogins.split(',').map(l => l.trim().toLowerCase());
      // GitHub profile has login property, but TypeScript doesn't know it
      const userLogin = ((profile as any)?.login || user?.name || '').toLowerCase();
      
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
