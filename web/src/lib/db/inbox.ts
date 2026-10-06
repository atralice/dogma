import { assigneeFor, reduceMapDecisions, type AppMap } from '@appmap/core';
import type { Db } from './db';
import type { GitHubPull } from './pulls';

// One decisions inbox across every open branch (spec 5g). The pending decisions of a branch are those that it adds or
// changes and that have no answer (D-21). Nobody opens a branch to find them. An item resolves when the decision gets
// an answer on the branch, or when the pull request merges or closes. The branch view still shows each branch's map.

/** The decisions that `files` (the paths a pull request changes) add or change, with no answer, at the head of a chain. */
export function pendingDecisions(map: AppMap, files: readonly string[]) {
  const changed = new Set(files);
  const log = reduceMapDecisions(map);
  return map.decisions
    .filter(({ file, data: d }) => changed.has(`.map/${file}`) && !d.answer && !log.supersededBy.has(d.uid))
    .map(({ data: d }) => d);
}

/** Replaces the inbox items of one pull request: the pending decisions while it is open, none once it closes. */
export async function indexInbox(db: Db, repo: number, p: GitHubPull, files: readonly string[], map: AppMap): Promise<void> {
  await db.query('DELETE FROM appmap.inbox_items WHERE repo_id = $1 AND pr = $2', [repo, p.number]);
  if (p.state !== 'open') return;
  for (const d of pendingDecisions(map, files)) {
    const since = d.proposed?.at && /^\d{4}-\d{2}-\d{2}/.test(String(d.proposed.at)) ? `${String(d.proposed.at).slice(0, 10)}T00:00:00Z` : p.created_at;
    await db.query(
      `INSERT INTO appmap.inbox_items (repo_id, pr, uid, decision_id, branch, head_sha, assignee, since)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING`,
      [repo, p.number, d.uid, d.id, p.head.ref, p.head.sha, assigneeFor(map, d) ?? null, since],
    );
  }
}

export interface InboxItem {
  pr: number;
  uid: string;
  decisionId: string;
  branch: string;
  headSha: string;
  assignee: string | null;
  since: string;
}

/** The open items of a repo, oldest first. */
export async function inboxItems(db: Db, repo: number): Promise<InboxItem[]> {
  const { rows } = await db.query<{ pr: number; uid: string; decision_id: string; branch: string; head_sha: string; assignee: string | null; since: Date }>(
    'SELECT pr, uid, decision_id, branch, head_sha, assignee, since FROM appmap.inbox_items WHERE repo_id = $1 ORDER BY since, pr, decision_id',
    [repo],
  );
  return rows.map((r) => ({ pr: r.pr, uid: r.uid, decisionId: r.decision_id, branch: r.branch, headSha: r.head_sha, assignee: r.assignee, since: new Date(r.since).toISOString() }));
}
