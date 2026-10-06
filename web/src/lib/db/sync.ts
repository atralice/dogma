import { createHmac, timingSafeEqual } from 'crypto';
import { checkFiles, type AppMap } from '@appmap/core';
import { repoId, type Db } from './db';
import { indexInbox } from './inbox';
import { pullRow, upsertPull, type GitHubPull } from './pulls';
import type { GitHubReader } from './rebuild';

// GitHub sync (spec 5g): the GitHub App sends webhooks for pull requests, pushes, checks, reviews and issues. Each pull
// request and each commit on the default branch is attached to the parts and zones it touched, as map ids. A commit
// that no pull request brought is a change outside the proof loop: "no proof attached". Git is evidence, not the
// source of decisions. "In flight" is derived from open pull requests when a page asks; it is never stored.

/** True when `signature` (the X-Hub-Signature-256 header) is the HMAC of `body` with the webhook secret. */
export function verifySignature(secret: string, body: string, signature: string | null): boolean {
  if (!signature?.startsWith('sha256=')) return false;
  const want = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`);
  const got = Buffer.from(signature);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** The map ids that `files` touch: their zones, the features and surfaces whose entry holds them. Sorted. */
export function changeSubjects(map: AppMap, files: readonly string[]): string[] {
  const subjects = new Set<string>();
  for (const f of checkFiles(map, files).files) {
    for (const z of f.zones) subjects.add(`zone:${z.id}`);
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
 * The pull request row, the parts and zones it touches, and its pending decisions (the inbox), all read from its files
 * at its head commit.
 */
export async function indexPull(db: Db, github: GitHubReader, repo: { id: number; fullName: string }, p: GitHubPull): Promise<void> {
  await upsertPull(db, repo.id, pullRow(p, repo.fullName));
  const [files, map, firstCommit] = await Promise.all([
    github.pullFiles(repo.fullName, p.number),
    github.mapAt(repo.fullName, p.head.sha),
    github.pullFirstCommitAt(repo.fullName, p.number),
  ]);
  await db.query('UPDATE appmap.pull_requests SET first_commit_at = $3 WHERE repo_id = $1 AND number = $2', [repo.id, p.number, firstCommit]);
  await setSubjects(db, 'pr_subjects', 'pr', repo.id, p.number, changeSubjects(map, files));
  await indexInbox(db, repo.id, p, files, map);
}

export interface CommitInfo {
  sha: string;
  at: string;
  author: string | null;
}

/**
 * A commit on the default branch. With a pull request it takes that pull request's parts. Without one it is outside
 * the proof loop, and its own files give its parts and zones (`files`, or read from GitHub when not given).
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
  const pr = pulls[0] ?? null;
  await db.query(
    `INSERT INTO appmap.commits (repo_id, sha, at, author, pr) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (repo_id, sha) DO UPDATE SET at = EXCLUDED.at, author = EXCLUDED.author, pr = EXCLUDED.pr`,
    [repo.id, c.sha, c.at, c.author?.toLowerCase() ?? null, pr],
  );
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

const PULL_REINDEX = new Set(['opened', 'reopened', 'synchronize', 'ready_for_review', 'converted_to_draft', 'edited', 'closed']);

/**
 * One webhook delivery. Every delivery goes in the event log as IDs and times; pull requests, pushes to the default
 * branch and reviews also update the index. Returns false for a delivery seen before.
 */
export async function handleWebhook(db: Db, github: GitHubReader, event: string, delivery: string | null, payload: any): Promise<boolean> {
  const fullName: string | undefined = payload?.repository?.full_name;
  if (!fullName) return false;
  const repo = { id: await repoId(db, fullName), fullName: fullName.toLowerCase() };
  const action: string | undefined = payload.action;
  const kind = action ? `${event}.${action}` : event;
  const pr: number | null = payload.pull_request?.number ?? payload.check_suite?.pull_requests?.[0]?.number ?? payload.check_run?.pull_requests?.[0]?.number ?? null;
  const sha: string | null = payload.after ?? payload.pull_request?.head?.sha ?? payload.check_suite?.head_sha ?? payload.check_run?.head_sha ?? null;
  const ticket: number | null = payload.issue?.number ?? null;
  const at: string = payload.review?.submitted_at ?? payload.pull_request?.updated_at ?? payload.issue?.updated_at ?? payload.head_commit?.timestamp ?? new Date().toISOString();
  const logged = await db.query(
    `INSERT INTO appmap.events (repo_id, source, kind, at, actor, pr, sha, ticket, count, delivery)
     VALUES ($1, 'github', $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (delivery) DO NOTHING RETURNING id`,
    [repo.id, kind, at, payload.sender?.login?.toLowerCase() ?? null, pr, sha, ticket, Array.isArray(payload.commits) ? payload.commits.length : null, delivery],
  );
  if (delivery && logged.rows.length === 0) return false;

  try {
    if (event === 'pull_request' && payload.pull_request && PULL_REINDEX.has(action ?? '')) {
      await indexPull(db, github, repo, payload.pull_request);
    } else if (event === 'push' && payload.ref === `refs/heads/${payload.repository.default_branch}` && !payload.deleted) {
      for (const c of payload.commits ?? []) {
        const files = [...(c.added ?? []), ...(c.removed ?? []), ...(c.modified ?? [])];
        // The map at the commit itself, as the rebuild reads it, so both give the same parts.
        await indexCommit(db, github, repo, { sha: c.id, at: c.timestamp, author: c.author?.username ?? null }, () => github.mapAt(repo.fullName, c.id), files);
      }
    } else if (event === 'pull_request_review' && payload.review && payload.pull_request) {
      await indexReview(db, repo.id, payload.pull_request.number, payload.review);
    }
  } catch (error) {
    // The delivery did not index: forget it, so that GitHub's redelivery (same delivery id) indexes it.
    const id = logged.rows[0]?.id;
    if (id !== undefined) await db.query('DELETE FROM appmap.events WHERE id = $1', [id]).catch(() => {});
    throw error;
  }
  return true;
}

/** An open pull request that touches a feature's zones: the feature is in flight (D-3). */
export interface InFlight {
  number: number;
  draft: boolean;
  /** It changes files under the feature's entry, not only files in its zones. */
  direct: boolean;
}

/** Derived from open pull requests when asked, never stored (spec 5g). */
export async function inFlight(db: Db, repo: number, feature: { id: string; zones?: string[] }): Promise<InFlight[]> {
  const zones = (feature.zones ?? []).map((z) => `zone:${z}`);
  const { rows } = await db.query<{ number: number; draft: boolean; direct: boolean }>(
    `SELECT p.number, p.draft, bool_or(s.subject = $3) AS direct
     FROM appmap.pull_requests p JOIN appmap.pr_subjects s ON s.repo_id = p.repo_id AND s.pr = p.number
     WHERE p.repo_id = $1 AND p.state = 'open' AND (s.subject = ANY($2) OR s.subject = $3)
     GROUP BY p.number, p.draft ORDER BY p.number DESC`,
    [repo, zones, `feature:${feature.id}`],
  );
  return rows;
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
}

/** Changes on the default branch since `since`, newest first, each with the parts and zones it touched. */
export async function changesSince(db: Db, repo: number, since: Date, subject?: string): Promise<ChangeRef[]> {
  const pulls = await db.query<{ number: number; merged_at: Date; author: string | null; has_proof: boolean; has_summary: boolean; subjects: string[] | null }>(
    `SELECT p.number, p.merged_at, p.author, p.has_proof, p.has_summary,
            array_remove(array_agg(s.subject ORDER BY s.subject), NULL) AS subjects
     FROM appmap.pull_requests p LEFT JOIN appmap.pr_subjects s ON s.repo_id = p.repo_id AND s.pr = p.number
     WHERE p.repo_id = $1 AND p.state = 'merged' AND p.merged_at > $2
     GROUP BY p.number, p.merged_at, p.author, p.has_proof, p.has_summary`,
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
    ...pulls.rows.map((p) => ({ kind: 'pr' as const, ref: String(p.number), at: new Date(p.merged_at).toISOString(), author: p.author, proof: p.has_proof, summary: p.has_summary, subjects: p.subjects ?? [] })),
    ...commits.rows.map((c) => ({ kind: 'commit' as const, ref: c.sha, at: new Date(c.at).toISOString(), author: c.author, proof: false, summary: false, subjects: c.subjects ?? [] })),
  ];
  return all.filter((c) => !subject || c.subjects.includes(subject)).sort((a, b) => b.at.localeCompare(a.at));
}
