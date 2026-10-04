import 'server-only';
import { githubAll, githubConditional, GitHubUnavailableError, repoPath } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import { ttlCache } from './ttl-cache';

// Branches, open pull requests, checks and reviews, kept 1 min per token: a page view in that minute costs no calls.
const MINUTE = 60 * 1000;
const lists = ttlCache<any[]>(500);
const listAll = <T>(path: string, token: string, what: string, key?: string): Promise<T[]> =>
  lists(`${token}:${path}`, MINUTE, () => githubAll<T>(path, token, what, key)) as Promise<T[]>;
import { orderBranches, summarizeChecks, summarizeReviews, type BranchOption, type PullStatus } from './branch-view';

interface OpenPull {
  number: number;
  title: string;
  url: string;
  head: string;
  sha: string;
  draft: boolean;
}

/**
 * A token that can read pull requests and checks, or the reason there is none. The App mints it apart from the
 * code token: if the App has no Pull requests or Checks permission, only the pull request status is missing.
 */
async function pullsToken(owner: string, repo: string, repoToken: string): Promise<{ token: string } | { unavailable: string }> {
  if (!isAppMode()) return { token: repoToken };
  try {
    return { token: await createAppInstallationToken(owner, repo, { pull_requests: 'read', checks: 'read', metadata: 'read' }) };
  } catch {
    return { unavailable: 'The GitHub App needs the Pull requests (read) and Checks (read) permissions to show pull request status.' };
  }
}

/** Open pull requests whose head branch is in this repo. Pull requests from forks have no branch here. */
async function openPulls(owner: string, repo: string, token: string): Promise<OpenPull[]> {
  const pulls = await listAll<any>(`${repoPath(owner, repo)}/pulls?state=open&sort=created&direction=desc`, token, 'Failed to read pull requests');
  return pulls
    .filter(p => p.head?.repo?.full_name?.toLowerCase() === `${owner}/${repo}`.toLowerCase())
    .map(p => ({ number: p.number, title: p.title, url: p.html_url, head: p.head.ref, sha: p.head.sha, draft: !!p.draft }));
}

async function pullStatus(owner: string, repo: string, pull: OpenPull, token: string): Promise<PullStatus> {
  const [runs, reviews] = await Promise.all([
    listAll<any>(`${repoPath(owner, repo)}/commits/${pull.sha}/check-runs`, token, 'Failed to read checks', 'check_runs').catch(() => null),
    listAll<any>(`${repoPath(owner, repo)}/pulls/${pull.number}/reviews`, token, 'Failed to read reviews').catch(() => null),
  ]);
  const { head, sha, ...ref } = pull;
  return { ...ref, checks: runs && summarizeChecks(runs), reviews: reviews && summarizeReviews(reviews) };
}

export interface BranchList {
  defaultBranch: string;
  names: string[];
  /** `null` when they could not be read. */
  pulls: OpenPull[] | null;
  auth: { token: string } | { unavailable: string };
}

/** The repo's branches and open pull requests. It does not depend on the branch shown, so it can start first. */
export async function listBranches(owner: string, repo: string, repoToken: string, defaultBranch: string): Promise<BranchList> {
  const auth = await pullsToken(owner, repo, repoToken);
  const [names, pulls] = await Promise.all([
    listAll<{ name: string }>(`${repoPath(owner, repo)}/branches`, repoToken, 'Failed to read branches').then(bs => bs.map(b => b.name), () => []),
    'token' in auth ? openPulls(owner, repo, auth.token).catch(() => null) : Promise.resolve(null),
  ]);
  return { defaultBranch, names, pulls, auth };
}

/** The branch picker's list, and the open pull request status of `current`. */
export async function branchOptions(owner: string, repo: string, list: BranchList, current: string): Promise<{
  branches: BranchOption[];
  pull?: PullStatus;
  pullUnavailable?: string;
}> {
  const { defaultBranch, names, pulls, auth } = list;
  const branches = orderBranches([defaultBranch, current, ...names], pulls ?? [], defaultBranch);
  if (current === defaultBranch) return { branches };
  const open = pulls?.find(p => p.head === current);
  const pull = open && 'token' in auth ? await pullStatus(owner, repo, open, auth.token) : undefined;
  const pullUnavailable = 'unavailable' in auth ? auth.unavailable : pulls === null ? 'Could not read the open pull requests.' : undefined;
  return { branches, pull, pullUnavailable };
}

/**
 * The head sha of `branch`, or null when the repo has no such branch (or it cannot be read). Conditional: an
 * unchanged branch answers 304, which costs no rate limit. GitHub being down still throws.
 */
export async function branchSha(owner: string, repo: string, branch: string, token: string): Promise<string | null> {
  const path = `${repoPath(owner, repo)}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`;
  try {
    return (await githubConditional<{ object?: { sha?: string } }>(path, token, 'Failed to read branch'))?.object?.sha ?? null;
  } catch (error) {
    if (error instanceof GitHubUnavailableError) throw error;
    return null;
  }
}
