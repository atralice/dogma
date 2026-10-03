import type { MapDiff } from './map-diff';

/** The cookie that holds the branch a user picked for one repo. Its path is `/r/<owner>/<repo>`, so each repo keeps its own. */
export const BRANCH_COOKIE = 'appmap-branch';
export const branchCookieOptions = (owner: string, repo: string) => ({
  path: `/r/${owner}/${repo}`,
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 60 * 60 * 24 * 30,
});

/**
 * A name git allows for a branch (a subset of `git check-ref-format`). The name comes from a URL or a cookie and goes
 * into a GitHub API path, so `..` and the like must never pass.
 */
export function isBranchName(name: string): boolean {
  return (
    name.length > 0 &&
    name.length <= 255 &&
    !/\.\.|\/\/|@\{|\.lock(\/|$)|\/\.|[\x00-\x20\x7f~^:?*[\\]/.test(name) &&
    !/^[/.-]|[/.]$/.test(name)
  );
}

export interface PullRef {
  number: number;
  title: string;
  url: string;
}

export interface BranchOption {
  name: string;
  /** The open pull request from this branch, if there is one. */
  pr?: PullRef;
}

export interface PullStatus extends PullRef {
  draft: boolean;
  /** `null` when the token cannot read checks. */
  checks: { passed: number; failed: number; pending: number } | null;
  /** Logins by their latest review. `null` when the token cannot read reviews. */
  reviews: { approved: string[]; changesRequested: string[] } | null;
}

/** What the branch picker and the branch bar show. */
export interface BranchView {
  /** The branch the map was read from. */
  current: string;
  defaultBranch: string;
  branches: BranchOption[];
  /** Set on a branch other than the default branch. */
  diff?: MapDiff;
  /** The open pull request from the current branch. */
  pull?: PullStatus;
  /** Why pull request status could not be read, e.g. a missing GitHub App permission. */
  pullUnavailable?: string;
}

/** The default branch first (the way back), then branches with an open pull request (newest first), then the rest by name. */
export function orderBranches(names: string[], pulls: Array<PullRef & { head: string }>, defaultBranch: string): BranchOption[] {
  const prOf = new Map<string, PullRef>();
  for (const { head, ...pr } of pulls) if (!prOf.has(head)) prOf.set(head, pr);
  const rank = (name: string) => (name === defaultBranch ? 0 : prOf.has(name) ? 1 : 2);
  const prOrder = (name: string) => -(prOf.get(name)?.number ?? 0);
  return [...new Set(names)]
    .sort((a, b) => rank(a) - rank(b) || prOrder(a) - prOrder(b) || a.localeCompare(b))
    .map(name => (prOf.has(name) ? { name, pr: prOf.get(name)! } : { name }));
}

/**
 * The first branch that exists, in order: the one the user picked, the one the deploy prefers, the default branch.
 * A picked branch that was deleted (merged) falls back instead of breaking the page. A picked default branch wins
 * over the deploy's preferred branch. `lookup` returns the head sha or null.
 */
export async function resolveBranch(
  candidates: Array<string | undefined>,
  defaultBranch: string,
  lookup: (branch: string) => Promise<string | null>
): Promise<{ branch: string; sha: string | null }> {
  for (const branch of candidates) {
    if (!branch || !isBranchName(branch)) continue;
    if (branch === defaultBranch) break;
    const sha = await lookup(branch);
    if (sha) return { branch, sha };
  }
  return { branch: defaultBranch, sha: await lookup(defaultBranch) };
}

const FAILED = new Set(['failure', 'timed_out', 'cancelled', 'action_required', 'startup_failure', 'stale']);

/** Counts check runs by result. A run that has not completed is pending. */
export function summarizeChecks(runs: Array<{ status: string; conclusion: string | null }>): NonNullable<PullStatus['checks']> {
  const counts = { passed: 0, failed: 0, pending: 0 };
  for (const run of runs) {
    if (run.status !== 'completed') counts.pending++;
    else if (FAILED.has(run.conclusion ?? '')) counts.failed++;
    else counts.passed++;
  }
  return counts;
}

/** Each reviewer's latest approving or blocking review. Comments do not count; a dismissed review clears the reviewer. */
export function summarizeReviews(reviews: Array<{ user: { login: string } | null; state: string }>): NonNullable<PullStatus['reviews']> {
  const latest = new Map<string, string>();
  for (const { user, state } of reviews) {
    if (!user) continue;
    if (state === 'APPROVED' || state === 'CHANGES_REQUESTED') latest.set(user.login, state);
    else if (state === 'DISMISSED') latest.delete(user.login);
  }
  const by = (state: string) => [...latest].filter(([, s]) => s === state).map(([login]) => login);
  return { approved: by('APPROVED'), changesRequested: by('CHANGES_REQUESTED') };
}
