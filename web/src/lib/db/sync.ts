import { createHmac, timingSafeEqual } from 'crypto';
import { checkFiles, type AppMap } from '@appmap/core';
import { repoId, type Db } from './db';
import { pullRow, upsertPull, type GitHubPull } from './pulls';
import type { GitHubReader } from './rebuild';

// GitHub sync (spec 5g). The database keeps finished work only: closed pull requests and commits on the default branch,
// each attached to the parts and modules it touched, as map ids. The GitHub App sends two webhooks: a pull request that
// closes, and a push to the default branch. A commit that no pull request brought is a change outside the proof loop:
// "no proof attached". Open pull requests (in flight, the decisions inbox) are read live (open-pulls.ts), never stored.
// Git is evidence, not the source of decisions.

/** True when `signature` (the X-Hub-Signature-256 header) is the HMAC of `body` with the webhook secret. */
export function verifySignature(secret: string, body: string, signature: string | null): boolean {
  if (!signature?.startsWith('sha256=')) return false;
  const want = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`);
  const got = Buffer.from(signature);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** The map ids that `files` touch: their modules, the features and surfaces whose entry holds them. Sorted. */
export function changeSubjects(map: AppMap, files: readonly string[]): string[] {
  const subjects = new Set<string>();
  for (const f of checkFiles(map, files).files) {
    for (const z of f.modules) subjects.add(`module:${z.id}`);
    for (const x of f.features) subjects.add(`feature:${x.id}`);
    for (const s of f.surfaces) subjects.add(`surface:${s.id}`);
  }
  return [...subjects].sort();
}

async function setSubjects(db: Db, table: 'pr_subjects' | 'commit_subjects', key: 'pr' | 'sha', repo: number, value: number | string, subjects: readonly string[]) {
  await db.query(`DELETE FROM appmap.${table} WHERE repo_id = $1 AND ${key} = $2`, [repo, value]);
  for (const subject of subjects) {
    await db.query(`INSERT INTO appmap.${table} (repo_id, ${key}, subject) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [repo, value, subject]);
  }
}

/**
 * A closed pull request: its row, the parts and modules it touches (its files at its head commit), when its first commit
 * was made, and its reviews.
 */
export async function indexPull(db: Db, github: GitHubReader, repo: { id: number; fullName: string }, p: GitHubPull): Promise<void> {
  await upsertPull(db, repo.id, pullRow(p, repo.fullName));
  const [files, map, commits, reviews] = await Promise.all([
    github.pullFiles(repo.fullName, p.number),
    github.mapAt(repo.fullName, p.head.sha),
    github.pullCommits(repo.fullName, p.number),
    github.pullReviews(repo.fullName, p.number),
  ]);
  await db.query('UPDATE appmap.pull_requests SET first_commit_at = $3 WHERE repo_id = $1 AND number = $2', [repo.id, p.number, commits[0]?.at ?? null]);
  if (p.merged_at) await linkCommits(db, repo.id, p.number, p.merged_at, [...commits, ...(p.merge_commit_sha ? [{ sha: p.merge_commit_sha, at: null }] : [])]);
  await setSubjects(db, 'pr_subjects', 'pr', repo.id, p.number, changeSubjects(map, files));
  for (const r of reviews) await indexReview(db, repo.id, p.number, r);
}

/**
 * The commits that a merged pull request brought: its own commits and its merge commit. The push to the default branch
 * and the "closed" webhook come in either order, and GitHub often does not yet know the pull request of a commit when
 * the push comes. So the pull request links its commits itself, and they never show as "no proof attached". A commit
 * of a squashed pull request never reaches the default branch: its row has a pull request, so no page shows it.
 */
async function linkCommits(db: Db, repo: number, pr: number, mergedAt: string, commits: ReadonlyArray<{ sha: string; at: string | null }>) {
  if (!commits.length) return;
  const shas = commits.map((c) => c.sha);
  await db.query(
    `INSERT INTO appmap.commits (repo_id, sha, at, pr)
     SELECT $1, c.sha, COALESCE(c.at, $3::timestamptz), $2 FROM unnest($4::text[], $5::timestamptz[]) AS c(sha, at)
     ON CONFLICT (repo_id, sha) DO UPDATE SET pr = EXCLUDED.pr`,
    [repo, pr, mergedAt, shas, commits.map((c) => c.at)],
  );
  await db.query('DELETE FROM appmap.commit_subjects WHERE repo_id = $1 AND sha = ANY($2::text[])', [repo, shas]);
}

export interface CommitInfo {
  sha: string;
  at: string;
  author: string | null;
}

/**
 * A commit on the default branch. With a pull request it takes that pull request's parts. Without one it is outside
 * the proof loop, and its own files give its parts and modules (`files`, or read from GitHub when not given).
 */
export async function indexCommit(
  db: Db,
  github: GitHubReader,
  repo: { id: number; fullName: string },
  c: CommitInfo,
  /** The map at the commit. Read only for a commit outside the proof loop. */
  map: () => Promise<AppMap>,
  files?: readonly string[],
): Promise<void> {
  const pulls = await github.commitPulls(repo.fullName, c.sha);
  // GitHub may not know the pull request yet: keep the one that the pull request linked (linkCommits).
  const { rows } = await db.query<{ pr: number | null }>(
    `INSERT INTO appmap.commits (repo_id, sha, at, author, pr) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (repo_id, sha) DO UPDATE SET at = EXCLUDED.at, author = EXCLUDED.author, pr = COALESCE(EXCLUDED.pr, appmap.commits.pr)
     RETURNING pr`,
    [repo.id, c.sha, c.at, c.author?.toLowerCase() ?? null, pulls[0] ?? null],
  );
  const pr = rows[0]?.pr ?? null;
  const subjects = pr === null ? changeSubjects(await map(), files ?? (await github.commitFiles(repo.fullName, c.sha))) : [];
  await setSubjects(db, 'commit_subjects', 'sha', repo.id, c.sha, subjects);
}

export interface ReviewInfo {
  id: number;
  state: string;
  user: { login: string } | null;
  submitted_at: string | null;
}

export async function indexReview(db: Db, repo: number, pr: number, r: ReviewInfo): Promise<void> {
  if (!r.submitted_at) return;
  await db.query(
    `INSERT INTO appmap.reviews (repo_id, id, pr, state, actor, at) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (repo_id, id) DO UPDATE SET state = EXCLUDED.state`,
    [repo, r.id, pr, r.state.toLowerCase(), r.user?.login?.toLowerCase() ?? null, r.submitted_at],
  );
}

export type WebhookResult = 'indexed' | 'duplicate' | 'ignored';

/**
 * One webhook delivery. Only finished work is indexed: a pull request that closes (merged or not), and a push to the
 * default branch. Any other delivery is ignored. An indexed delivery goes in the event log as IDs and times, so that
 * GitHub sending it again counts once.
 */
export async function handleWebhook(db: Db, github: GitHubReader, event: string, delivery: string | null, payload: any): Promise<WebhookResult> {
  const fullName: string | undefined = payload?.repository?.full_name;
  const closed = event === 'pull_request' && payload?.action === 'closed' && payload.pull_request;
  const toMain = event === 'push' && payload?.ref === `refs/heads/${payload?.repository?.default_branch}` && !payload.deleted;
  if (!fullName || (!closed && !toMain)) return 'ignored';
  const repo = { id: await repoId(db, fullName), fullName: fullName.toLowerCase() };
  const at: string = payload.pull_request?.closed_at ?? payload.head_commit?.timestamp ?? new Date().toISOString();
  const logged = await db.query(
    `INSERT INTO appmap.events (repo_id, source, kind, at, actor, pr, sha, count, delivery)
     VALUES ($1, 'github', $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (delivery) DO NOTHING RETURNING id`,
    [repo.id, closed ? 'pull_request.closed' : 'push', at, payload.sender?.login?.toLowerCase() ?? null, payload.pull_request?.number ?? null, payload.after ?? payload.pull_request?.head?.sha ?? null, Array.isArray(payload.commits) ? payload.commits.length : null, delivery],
  );
  if (delivery && logged.rows.length === 0) return 'duplicate';

  try {
    if (closed) {
      await indexPull(db, github, repo, payload.pull_request);
    } else {
      for (const c of payload.commits ?? []) {
        const files = [...(c.added ?? []), ...(c.removed ?? []), ...(c.modified ?? [])];
        // The map at the commit itself, as the rebuild reads it, so both give the same parts.
        await indexCommit(db, github, repo, { sha: c.id, at: c.timestamp, author: c.author?.username ?? null }, () => github.mapAt(repo.fullName, c.id), files);
      }
    }
  } catch (error) {
    // The delivery did not index: forget it, so that GitHub's redelivery (same delivery id) indexes it.
    const id = logged.rows[0]?.id;
    if (id !== undefined) await db.query('DELETE FROM appmap.events WHERE id = $1', [id]).catch(() => {});
    throw error;
  }
  return 'indexed';
}

/** One change on the default branch: a merged pull request, or a commit that no pull request brought. */
export interface ChangeRef {
  kind: 'pr' | 'commit';
  /** The pull request number, or the commit sha. */
  ref: string;
  at: string;
  author: string | null;
  /** A merged pull request with a proof bundle. A commit outside the proof loop never has one. */
  proof: boolean;
  /** The pull request description has a plain summary. */
  summary: boolean;
  subjects: string[];
  /** GitHub logins that approved the pull request, in lower case. A commit outside the proof loop has none. */
  approvers?: string[];
}

/** Changes on the default branch since `since`, newest first, each with the parts and modules it touched. */
export async function changesSince(db: Db, repo: number, since: Date, subject?: string): Promise<ChangeRef[]> {
  const pulls = await db.query<{ number: number; merged_at: Date; author: string | null; has_proof: boolean; has_summary: boolean; subjects: string[] | null; approvers: string[] | null }>(
    `SELECT p.number, p.merged_at, p.author, p.has_proof, p.has_summary,
            array_remove(array_agg(s.subject ORDER BY s.subject), NULL) AS subjects,
            ARRAY(SELECT DISTINCT r.actor FROM appmap.reviews r WHERE r.repo_id = p.repo_id AND r.pr = p.number AND r.state = 'approved' AND r.actor IS NOT NULL ORDER BY r.actor) AS approvers
     FROM appmap.pull_requests p LEFT JOIN appmap.pr_subjects s ON s.repo_id = p.repo_id AND s.pr = p.number
     WHERE p.repo_id = $1 AND p.state = 'merged' AND p.merged_at > $2
     GROUP BY p.repo_id, p.number, p.merged_at, p.author, p.has_proof, p.has_summary`,
    [repo, since],
  );
  const commits = await db.query<{ sha: string; at: Date; author: string | null; subjects: string[] | null }>(
    `SELECT c.sha, c.at, c.author, array_remove(array_agg(s.subject ORDER BY s.subject), NULL) AS subjects
     FROM appmap.commits c LEFT JOIN appmap.commit_subjects s ON s.repo_id = c.repo_id AND s.sha = c.sha
     WHERE c.repo_id = $1 AND c.pr IS NULL AND c.at > $2
     GROUP BY c.sha, c.at, c.author`,
    [repo, since],
  );
  const all: ChangeRef[] = [
    ...pulls.rows.map((p) => ({ kind: 'pr' as const, ref: String(p.number), at: new Date(p.merged_at).toISOString(), author: p.author, proof: p.has_proof, summary: p.has_summary, subjects: p.subjects ?? [], approvers: p.approvers ?? [] })),
    ...commits.rows.map((c) => ({ kind: 'commit' as const, ref: c.sha, at: new Date(c.at).toISOString(), author: c.author, proof: false, summary: false, subjects: c.subjects ?? [] })),
  ];
  return all.filter((c) => !subject || c.subjects.includes(subject)).sort((a, b) => b.at.localeCompare(a.at));
}
