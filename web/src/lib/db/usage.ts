import type { Db } from './db';

// Usage events from the plugin (spec 5f): sessions, permission asks, control-hook asks, tokens and agent time.
// The server takes only these fields, as ids, counts and times. Anything else in the body is dropped.

const KINDS = new Set(['session-start', 'session-end', 'stop', 'permission-ask', 'control-ask', 'control-refuse']);

export interface CheckedUsage {
  kind: string;
  repo: string;
  session: string;
  at: Date;
  ticket: number | null;
  tokens: number | null;
  ms: number | null;
}

const count = (v: unknown, max: number) => (Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : null);

/** The event to store, or why not. A time more than a day off is set to now. */
export function checkUsage(body: unknown, now: Date = new Date()): CheckedUsage | { error: string } {
  const b = body as Record<string, unknown>;
  if (!b || typeof b !== 'object') return { error: 'Send a JSON object.' };
  if (typeof b.kind !== 'string' || !KINDS.has(b.kind)) return { error: 'Unknown kind.' };
  // A GitHub owner is letters, digits and hyphens; a repo name is never `.` or `..`.
  if (typeof b.repo !== 'string' || !/^[A-Za-z0-9-]+\/(?!\.{1,2}$)[\w.-]+$/.test(b.repo)) return { error: 'repo: owner/repo.' };
  if (typeof b.session !== 'string' || !/^[0-9a-f]{8,64}$/.test(b.session)) return { error: 'session: a hash.' };
  const at = typeof b.at === 'string' ? new Date(b.at) : now;
  const fair = !Number.isNaN(at.getTime()) && Math.abs(at.getTime() - now.getTime()) < 86_400_000;
  return {
    kind: b.kind,
    repo: b.repo.toLowerCase(),
    session: b.session,
    at: fair ? at : now,
    ticket: count(b.ticket, 10_000_000),
    tokens: count(b.tokens, 10_000_000_000),
    ms: count(b.ms, 30 * 86_400_000),
  };
}

export async function recordUsage(db: Db, repo: number, e: CheckedUsage): Promise<void> {
  await db.query(
    `INSERT INTO appmap.events (repo_id, source, kind, at, session, ticket, tokens, ms) VALUES ($1, 'plugin', $2, $3, $4, $5, $6, $7)`,
    [repo, e.kind, e.at, e.session, e.ticket, e.tokens, e.ms],
  );
}

/** Sessions that started in the last 12 hours, have had an event in the last hour, and have not ended: agents running now. */
export async function agentsRunning(db: Db, repo: number, now: Date = new Date()): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM (
       SELECT session FROM appmap.events
       WHERE repo_id = $1 AND source = 'plugin' AND at > $2::timestamptz - interval '12 hours'
       GROUP BY session
       HAVING bool_or(kind = 'session-start') AND NOT bool_or(kind = 'session-end') AND max(at) > $2::timestamptz - interval '1 hour'
     ) s`,
    [repo, now],
  );
  return rows[0].n;
}
