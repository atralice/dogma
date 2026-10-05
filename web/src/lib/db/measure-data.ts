import type { Db } from './db';
import type { MeasureData } from '../measurement';

const iso = (d: Date | string | null) => (d === null ? null : new Date(d).toISOString());

/** The rows the measurement page needs, as ids, counts and times. */
export async function loadMeasureData(db: Db, repo: number, refusedOptions: number): Promise<MeasureData> {
  const [pulls, reviews, picks, stepIns, sessions, first] = await Promise.all([
    db.query<any>('SELECT number, state, created_at, merged_at, first_commit_at, closes, author, head_ref FROM appmap.pull_requests WHERE repo_id = $1', [repo]),
    db.query<any>('SELECT pr, state, actor, at FROM appmap.reviews WHERE repo_id = $1', [repo]),
    db.query<any>(`SELECT ticket, at, run, count, important FROM appmap.events WHERE repo_id = $1 AND kind = 'ticket-pick'`, [repo]),
    db.query<any>(`SELECT ticket, at FROM appmap.events WHERE repo_id = $1 AND kind IN ('step-in', 'permission-ask', 'control-ask')`, [repo]),
    db.query<any>(`SELECT session, kind, at, ticket, tokens FROM appmap.events WHERE repo_id = $1 AND source = 'plugin'`, [repo]),
    db.query<any>('SELECT min(at) AS at FROM appmap.events WHERE repo_id = $1', [repo]),
  ]);
  return {
    pulls: pulls.rows.map((p) => ({ number: p.number, state: p.state, createdAt: iso(p.created_at)!, mergedAt: iso(p.merged_at), firstCommitAt: iso(p.first_commit_at), closes: p.closes ?? [], author: p.author, headRef: p.head_ref })),
    reviews: reviews.rows.map((r) => ({ pr: r.pr, state: r.state, actor: r.actor, at: iso(r.at)! })),
    picks: picks.rows.map((p) => ({ ticket: p.ticket, at: iso(p.at)!, run: p.run, count: p.count, important: p.important })),
    stepIns: stepIns.rows.map((s) => ({ ticket: s.ticket, at: iso(s.at)! })),
    sessions: sessions.rows.map((s) => ({ session: s.session, kind: s.kind, at: iso(s.at)!, ticket: s.ticket, tokens: s.tokens === null ? null : Number(s.tokens) })),
    firstEventAt: iso(first.rows[0]?.at ?? null),
    refusedOptions,
  };
}
