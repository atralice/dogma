import { PROOF_START, SUMMARY_START } from '@appmap/core';
import type { Db } from './db';

/** A pull request as the GitHub REST API and the pull_request webhook give it: only the fields AppMap reads. */
export interface GitHubPull {
  number: number;
  title?: string;
  state: 'open' | 'closed';
  draft?: boolean;
  merged_at: string | null;
  closed_at: string | null;
  created_at: string;
  body?: string | null;
  user: { login: string } | null;
  head: { ref: string; sha: string };
  base: { ref: string };
  /** The commit that the merge put on the base branch: a merge commit, or the squashed or rebased commit. */
  merge_commit_sha?: string | null;
}

/** One row of appmap.pull_requests: IDs, flags and times. The body is read for flags, then dropped. */
export interface PullRow {
  number: number;
  state: 'open' | 'closed' | 'merged';
  draft: boolean;
  author: string | null;
  headRef: string;
  headSha: string;
  baseRef: string;
  createdAt: string;
  closedAt: string | null;
  mergedAt: string | null;
  closes: number[];
  hasProof: boolean;
  hasSummary: boolean;
}

const CLOSING = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+(?:#|https:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/issues\/)(\d+)/gi;

/** The issues a pull request description closes ("Closes #43", or a link to an issue of the same repo), in order. */
export function closingIssues(body: string, fullName: string): number[] {
  const found = new Set<number>();
  for (const m of body.matchAll(CLOSING)) if (!m[1] || m[1].toLowerCase() === fullName.toLowerCase()) found.add(Number(m[2]));
  return [...found];
}

/** True when `marker` is on a line of its own: a description can name the markers in its text. */
const hasBlock = (body: string, marker: string) => body.split(/\r?\n/).some((l) => l.trim() === marker);

export function pullRow(p: GitHubPull, fullName: string): PullRow {
  const body = p.body ?? '';
  return {
    number: p.number,
    state: p.merged_at ? 'merged' : p.state,
    draft: !!p.draft,
    author: p.user?.login?.toLowerCase() ?? null,
    headRef: p.head.ref,
    headSha: p.head.sha,
    baseRef: p.base.ref,
    createdAt: p.created_at,
    closedAt: p.closed_at,
    mergedAt: p.merged_at,
    closes: closingIssues(body, fullName),
    hasProof: hasBlock(body, PROOF_START),
    hasSummary: hasBlock(body, SUMMARY_START),
  };
}

export async function upsertPull(db: Db, repoId: number, r: PullRow): Promise<void> {
  await db.query(
    `INSERT INTO appmap.pull_requests
       (repo_id, number, state, draft, author, head_ref, head_sha, base_ref, created_at, closed_at, merged_at, closes, has_proof, has_summary)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (repo_id, number) DO UPDATE SET
       state = EXCLUDED.state, draft = EXCLUDED.draft, author = EXCLUDED.author, head_ref = EXCLUDED.head_ref,
       head_sha = EXCLUDED.head_sha, base_ref = EXCLUDED.base_ref, created_at = EXCLUDED.created_at,
       closed_at = EXCLUDED.closed_at, merged_at = EXCLUDED.merged_at, closes = EXCLUDED.closes,
       has_proof = EXCLUDED.has_proof, has_summary = EXCLUDED.has_summary`,
    [repoId, r.number, r.state, r.draft, r.author, r.headRef, r.headSha, r.baseRef, r.createdAt, r.closedAt, r.mergedAt, r.closes, r.hasProof, r.hasSummary],
  );
}

/** The metrics that come from pull requests. A rebuild must give the same numbers (spec 4d, Phase 1b AC 1). */
export interface PullMetrics {
  merged: number;
  /** Closed without a merge. */
  closed: number;
  mergedWithProof: number;
  /** Merged pull requests per UTC day, e.g. { '2026-10-04': 3 }. */
  mergedPerDay: Record<string, number>;
  /** Hours from open to merge, the median. Null with no merged pull request. */
  medianHoursToMerge: number | null;
}

export async function pullMetrics(db: Db, repoId: number): Promise<PullMetrics> {
  const { rows } = await db.query<{ state: string; has_proof: boolean; created_at: Date; merged_at: Date | null }>(
    'SELECT state, has_proof, created_at, merged_at FROM appmap.pull_requests WHERE repo_id = $1',
    [repoId],
  );
  const merged = rows.filter((r) => r.state === 'merged' && r.merged_at);
  const perDay: Record<string, number> = {};
  for (const r of merged) {
    const day = new Date(r.merged_at!).toISOString().slice(0, 10);
    perDay[day] = (perDay[day] ?? 0) + 1;
  }
  const hours = merged.map((r) => (new Date(r.merged_at!).getTime() - new Date(r.created_at).getTime()) / 3_600_000).sort((a, b) => a - b);
  const mid = hours.length >> 1;
  return {
    merged: merged.length,
    closed: rows.filter((r) => r.state === 'closed').length,
    mergedWithProof: merged.filter((r) => r.has_proof).length,
    mergedPerDay: Object.fromEntries(Object.entries(perDay).sort()),
    medianHoursToMerge: hours.length === 0 ? null : hours.length % 2 ? hours[mid] : (hours[mid - 1] + hours[mid]) / 2,
  };
}
