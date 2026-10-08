import 'next-auth/jwt';
import type { InvitedIdentity } from '@/lib/invites';

declare module 'next-auth/jwt' {
  interface JWT {
    accessToken?: string;
    login?: string;
    /** Set for a person with no GitHub account who signed in by invitation (#93). */
    invited?: InvitedIdentity;
  }
}
