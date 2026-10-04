import 'server-only';
import { requireRepoToken } from './auth';
import { github, githubAll, json, repoPath } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import type { Ticket } from './ticket-prompt';
import { ttlCache } from './ttl-cache';

/**
 * True when the token cannot read the issues: no access (403, but not a rate limit), no repo (404), or issues
 * turned off (410). A primary rate limit has no requests remaining; a secondary one sends retry-after.
 */
const noIssueAccess = (res: Response) =>
  res.status === 404 ||
  res.status === 410 ||
  (res.status === 403 && res.headers.get('x-ratelimit-remaining') !== '0' && !res.headers.has('retry-after'));

const tickets = ttlCache<Ticket[] | null>(200);

/**
 * All the open issues of a repo, as tickets, the most recently updated first. Pull requests are left out.
 * `null` when the token cannot read issues: the GitHub App then needs the Issues (read) permission. Other
 * errors throw.
 */
export function openTickets(owner: string, repo: string, token: string): Promise<Ticket[] | null> {
  // Kept 1 min, keyed by token: a reload or a second visitor costs no calls, and a new issue shows within a minute.
  return tickets(`${token}:${owner.toLowerCase()}/${repo.toLowerCase()}`, 60 * 1000, () => readOpenTickets(owner, repo, token));
}

async function readOpenTickets(owner: string, repo: string, token: string): Promise<Ticket[] | null> {
  const probe = await github(`${repoPath(owner, repo)}/issues?state=open&per_page=1`, token, { cache: 'no-store' });
  if (noIssueAccess(probe)) return null;
  await json(probe, 'Failed to read issues');
  // One request for each 100 open issues and pull requests.
  const issues = await githubAll<any>(`${repoPath(owner, repo)}/issues?state=open&sort=updated`, token, 'Failed to read issues');
  return issues
    .filter(i => !i.pull_request)
    .map(i => ({
      number: i.number,
      title: i.title,
      url: i.html_url,
      body: i.body ?? '',
      labels: (i.labels ?? []).map((l: { name?: string } | string) => (typeof l === 'string' ? l : l.name ?? '')).filter(Boolean),
    }));
}

/**
 * A token that can read the issues of `owner/repo`. The App mints it apart from the code token: if the App
 * has no Issues permission, only the Tickets page fails, not the map.
 */
export async function requireIssuesToken(owner: string, repo: string): Promise<string> {
  // Also the access check: the signed-in login must be able to read the repo on GitHub.
  const repoToken = await requireRepoToken(owner, repo);
  if (!isAppMode()) return repoToken;
  return createAppInstallationToken(owner, repo, { issues: 'read', metadata: 'read' });
}
