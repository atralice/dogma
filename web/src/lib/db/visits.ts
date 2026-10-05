import type { Db } from './db';

// "What changed since your last visit" (spec 5h). A visit within 30 minutes of the one before is the same visit, so a
// reload keeps the same list. Read state: a rebuild resets it.

export const SAME_VISIT_MS = 30 * 60 * 1000;

/** Records a view of `page` and returns the start of "since your last visit": null on the first visit. */
export async function recordVisit(db: Db, login: string, repo: number, page: string, now: Date = new Date()): Promise<Date | null> {
  const who = login.toLowerCase();
  await db.query(
    `INSERT INTO appmap.users (login, first_seen_at, last_seen_at) VALUES ($1, $2, $2)
     ON CONFLICT (login) DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at`,
    [who, now],
  );
  const { rows } = await db.query<{ last_at: Date; previous_at: Date | null }>(
    'SELECT last_at, previous_at FROM appmap.visits WHERE login = $1 AND repo_id = $2 AND page = $3',
    [who, repo, page],
  );
  const row = rows[0];
  const newVisit = !row || now.getTime() - new Date(row.last_at).getTime() > SAME_VISIT_MS;
  const previous = !row ? null : newVisit ? new Date(row.last_at) : row.previous_at && new Date(row.previous_at);
  await db.query(
    `INSERT INTO appmap.visits (login, repo_id, page, last_at, previous_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (login, repo_id, page) DO UPDATE SET last_at = EXCLUDED.last_at, previous_at = EXCLUDED.previous_at`,
    [who, repo, page, now, previous],
  );
  return previous;
}
