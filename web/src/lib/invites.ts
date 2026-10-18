import { createHash, randomBytes } from 'crypto';
import type { Db } from './db/db';
import { repoId } from './db/db';

// Sign-in for people with no GitHub account (spec 7 open question 2, #93). The developer invites a person of the map by
// name. AppMap makes a one-time link; the person opens it and is signed in. The database keeps the login identity (the
// invited person row) and a hash of the link code, never the code itself. Still single-tenant: one database per deployment.

/** How long an invitation link works. */
export const INVITE_DAYS = 7;

/** What a session of an invited person carries. */
export interface InvitedIdentity {
  /** The invited person row. */
  userId: number;
  /** The person id in `.map/appmap.yaml`. */
  personId: string;
  /** `owner/repo` in lower case: the one repo this person can open. */
  repo: string;
  /**
   * When the invited person row was made, in microseconds. Ids start again after a full rebuild, so the session also
   * names its row by this time: a row made again after a rebuild never matches an old session.
   */
  since: string;
}

const hash = (code: string) => createHash('sha256').update(code).digest('hex');
/** The creation time of an invited person row, in microseconds, as text: the same in every time zone. */
const SINCE = '(extract(epoch from created_at) * 1000000)::bigint::text';

/** Makes a one-time invitation for `personId` to open `fullName`. Returns the code for the link. */
export async function createInvite(db: Db, fullName: string, personId: string, invitedBy: string, now = new Date()): Promise<string> {
  const code = randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO appmap.invites (code_hash, repo_id, person_id, invited_by, created_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6)`,
    [hash(code), await repoId(db, fullName), personId, invitedBy.toLowerCase(), now, new Date(now.getTime() + INVITE_DAYS * 86_400_000)],
  );
  await db.query(`INSERT INTO appmap.audit_log (actor, action, repo_id, ref) VALUES ($1, 'invite', $2, $3)`, [invitedBy.toLowerCase(), await repoId(db, fullName), personId]);
  return code;
}

/**
 * Uses an invitation: once, before it expires. Makes (or keeps) the invited person row and returns the identity for the
 * session. Null for an unknown, used or expired code.
 */
export async function redeemInvite(db: Db, code: string, now = new Date()): Promise<InvitedIdentity | null> {
  if (!code || code.length > 100) return null;
  const { rows } = await db.query<{ repo_id: number; person_id: string; invited_by: string; full_name: string }>(
    `UPDATE appmap.invites i SET used_at = $2 FROM appmap.repos r
     WHERE i.code_hash = $1 AND i.used_at IS NULL AND i.expires_at > $2 AND r.id = i.repo_id
     RETURNING i.repo_id, i.person_id, i.invited_by, r.full_name`,
    [hash(code), now],
  );
  const invite = rows[0];
  if (!invite) return null;
  const user = await db.query<{ id: string; since: string }>(
    `INSERT INTO appmap.invited_people (repo_id, person_id, invited_by, last_seen_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (repo_id, person_id) DO UPDATE SET invited_by = EXCLUDED.invited_by, last_seen_at = EXCLUDED.last_seen_at
     RETURNING id, ${SINCE} AS since`,
    [invite.repo_id, invite.person_id, invite.invited_by, now],
  );
  await db.query(`INSERT INTO appmap.audit_log (actor, action, repo_id, ref) VALUES ($1, 'invite.redeem', $2, $3)`, [`person:${invite.person_id}`, invite.repo_id, invite.person_id]);
  return { userId: Number(user.rows[0].id), personId: invite.person_id, repo: invite.full_name, since: user.rows[0].since };
}

/** True while the invited person row exists: a rebuild, or removing the row, ends every session of that person. */
export async function isInvitedPersonActive(db: Db, identity: InvitedIdentity, now = new Date()): Promise<boolean> {
  const { rows } = await db.query(
    `UPDATE appmap.invited_people p SET last_seen_at = $4 FROM appmap.repos r
     WHERE p.id = $1 AND p.person_id = $2 AND r.id = p.repo_id AND r.full_name = $3 AND ${SINCE.replace(/created_at/, 'p.created_at')} = $5 RETURNING p.id`,
    [identity.userId, identity.personId, identity.repo.toLowerCase(), now, identity.since ?? null],
  );
  return rows.length > 0;
}

/** An invited person opens only the repo of the invitation (#93). */
export function isInvitedRepo(identity: Pick<InvitedIdentity, 'repo'>, owner: string, repo: string): boolean {
  return identity.repo.toLowerCase() === `${owner}/${repo}`.toLowerCase();
}

export type InvitedAccess =
  | { kind: 'open' }
  /** As GitHub does for a repo a login cannot read: the visitor cannot tell which repos exist. */
  | { kind: 'not-found' }
  /** The invited person row is gone (a rebuild, or removed): sign in again with a new invitation. */
  | { kind: 'signed-out' }
  /** A page that an invited person does not open: the home of the repo instead. */
  | { kind: 'redirect'; to: string };

/** The pages of a repo that an invited person opens, after `/r/<owner>/<repo>`: the same window, fewer areas (D-172-1). */
const INVITED_PAGES = ['', '/map', '/f', '/fl', '/decisions', '/control', '/picture'];

/**
 * What an invited person gets when they open `path` in `owner/repo`. `action`: the request runs a server action. The path
 * of an action is only where it was posted, not what it does, so an invited person runs only the actions that allow it
 * (`actionAllowed`: answering a decision, sending control changes). Any other action is refused. A private repo opens too.
 * The person opens the Map, the flow and feature pages, Decisions and Control (D-172-1).
 */
export function invitedAccess(a: { appMode: boolean; sameRepo: boolean; active: boolean; inInstallation: boolean; owner: string; repo: string; path: string; action?: boolean; actionAllowed?: boolean }): InvitedAccess {
  if (!a.appMode || !a.sameRepo || !a.inInstallation) return { kind: 'not-found' };
  if (!a.active) return { kind: 'signed-out' };
  if (a.action && !a.actionAllowed) return { kind: 'not-found' };
  const home = `/r/${a.owner}/${a.repo}`;
  const rest = a.path.startsWith(home) ? a.path.slice(home.length).replace(/[?#].*$/, '') : null;
  const page = rest === null || (rest !== '' && !rest.startsWith('/')) ? null : (rest.match(/^\/[^/]*/)?.[0] ?? '');
  return page !== null && INVITED_PAGES.includes(page) ? { kind: 'open' } : { kind: 'redirect', to: home };
}
