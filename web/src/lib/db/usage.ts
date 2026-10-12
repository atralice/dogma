import type { Db } from './db';

// Usage events from the harnesses (spec 5f): sessions, permission asks, control-hook asks, tokens and agent time.
// The server takes only these fields, as ids, counts and times. Anything else in the body is dropped. Every session
// counts: one outside a GitHub repo has a hash of its folder instead. Events are kept by repo name in their own schema,
// which a rebuild does not drop (migration 009).

const KINDS = new Set(['session-start', 'session-end', 'stop', 'permission-ask', 'control-ask', 'control-refuse']);

export interface CheckedUsage {
  kind: string;
  harness: string;
  repo: string | null;
  folder: string | null;
  session: string;
  at: Date;
  ticket: number | null;
  /** New tokens: input, output and cache writes. Never the cache reads. */
  tokens: number | null;
  input: number | null;
  output: number | null;
  cacheWrite: number | null;
  cacheRead: number | null;
  ms: number | null;
  /** New tokens so far, by workflow step and model (#107). */
  split: Array<{ step?: string; model?: string; tokens: number }> | null;
}

/** A split as AppMap takes it: at most 50 parts, step ids as `map step` writes them, model ids, whole counts. */
function checkSplit(v: unknown): CheckedUsage['split'] {
  if (!Array.isArray(v) || v.length === 0 || v.length > 50) return null;
  const ok = v.every((s: any) =>
    s && Number.isSafeInteger(s.tokens) && s.tokens >= 0 && s.tokens <= 10_000_000_000 &&
    (s.step === undefined || (typeof s.step === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(s.step))) &&
    (s.model === undefined || (typeof s.model === 'string' && /^[A-Za-z0-9._:/[\]-]{1,64}$/.test(s.model))) &&
    Object.keys(s).every((k) => k === 'step' || k === 'model' || k === 'tokens'),
  );
  return ok ? v.map((s: any) => ({ ...(s.step && { step: s.step }), ...(s.model && { model: s.model }), tokens: s.tokens })) : null;
}

const HASH = /^[0-9a-f]{8,64}$/;
const count = (v: unknown, max: number) => (Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : null);

/** The event to store, or why not. A time more than a day off is set to now. */
export function checkUsage(body: unknown, now: Date = new Date()): CheckedUsage | { error: string } {
  const b = body as Record<string, unknown>;
  if (!b || typeof b !== 'object') return { error: 'Send a JSON object.' };
  if (typeof b.kind !== 'string' || !KINDS.has(b.kind)) return { error: 'Unknown kind.' };
  // A GitHub owner is letters, digits and hyphens; a repo name is never `.` or `..`.
  if (b.repo !== undefined && (typeof b.repo !== 'string' || !/^[A-Za-z0-9-]+\/(?!\.{1,2}$)[\w.-]+$/.test(b.repo))) return { error: 'repo: owner/repo.' };
  if (b.folder !== undefined && (typeof b.folder !== 'string' || !HASH.test(b.folder))) return { error: 'folder: a hash.' };
  if (b.repo === undefined && b.folder === undefined) return { error: 'Send repo or folder.' };
  if (b.harness !== undefined && (typeof b.harness !== 'string' || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(b.harness))) return { error: 'harness: a short id.' };
  if (typeof b.session !== 'string' || !HASH.test(b.session)) return { error: 'session: a hash.' };
  const at = typeof b.at === 'string' ? new Date(b.at) : now;
  const fair = !Number.isNaN(at.getTime()) && Math.abs(at.getTime() - now.getTime()) < 86_400_000;
  return {
    kind: b.kind,
    harness: (b.harness as string | undefined) ?? 'claude-code',
    repo: typeof b.repo === 'string' ? b.repo.toLowerCase() : null,
    folder: typeof b.repo === 'string' ? null : (b.folder as string),
    session: b.session,
    at: fair ? at : now,
    ticket: count(b.ticket, 10_000_000),
    tokens: count(b.tokens, 10_000_000_000),
    input: count(b.input, 10_000_000_000),
    output: count(b.output, 10_000_000_000),
    cacheWrite: count(b.cacheWrite, 10_000_000_000),
    cacheRead: count(b.cacheRead, 1_000_000_000_000),
    ms: count(b.ms, 30 * 86_400_000),
    split: checkSplit(b.split),
  };
}

export async function recordUsage(db: Db, e: CheckedUsage): Promise<void> {
  await db.query(
    `INSERT INTO appmap_usage.events (harness, repo, folder, session, kind, at, ticket, tokens, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens, ms, split)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [e.harness, e.repo, e.folder, e.session, e.kind, e.at, e.ticket, e.tokens, e.input, e.output, e.cacheWrite, e.cacheRead, e.ms, e.split && JSON.stringify(e.split)],
  );
}

/** The usage events of a repo, by its id in the appmap schema. */
export const REPO_USAGE = `SELECT * FROM appmap_usage.events WHERE repo = (SELECT full_name FROM appmap.repos WHERE id = $1)`;

/** Sessions that started in the last 12 hours, have had an event in the last hour, and have not ended: agents running now. */
export async function agentsRunning(db: Db, repo: number, now: Date = new Date()): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM (
       SELECT session FROM (${REPO_USAGE}) u
       WHERE at > $2::timestamptz - interval '12 hours'
       GROUP BY session
       HAVING bool_or(kind = 'session-start') AND NOT bool_or(kind = 'session-end') AND max(at) > $2::timestamptz - interval '1 hour'
     ) s`,
    [repo, now],
  );
  return rows[0].n;
}
