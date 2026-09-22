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
    async signIn({ user }) {
      // Store userId for handoff
      return true;
    },
    async redirect({ url, baseUrl }) {
      // After OAuth, always go through callback to handle handoff
      if (url.startsWith(baseUrl)) {
        return '/auth/callback';
      }
      return baseUrl;
    },
  },
  pages: {
    signIn: '/auth/signin',
    signOut: '/auth/signout',
    newUser: '/auth/callback',
  },
  secret: process.env.NEXTAUTH_SECRET,
};
