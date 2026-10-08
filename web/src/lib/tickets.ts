import 'server-only';
import { requireRepoToken } from './auth';
import { github, githubAll, json, repoPath } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import { pullsByIssue, type PullNode, type Ticket, type TicketPull } from './ticket-prompt';

/**
 * True when the token cannot read the issues: no access (403, but not a rate limit), no repo (404), or issues
 * turned off (410). A primary rate limit has no requests remaining; a secondary one sends retry-after.
 */
const noIssueAccess = (res: Response) =>
  res.status === 404 ||
  res.status === 410 ||
  (res.status === 403 && res.headers.get('x-ratelimit-remaining') !== '0' && !res.headers.has('retry-after'));

/**
 * All the open issues of a repo, as tickets, the most recently updated first. Pull requests are left out.
 * `null` when the token cannot read issues: the GitHub App then needs the Issues (read) permission. Other
 * errors throw.
 */
export async function openTickets(owner: string, repo: string, token: string): Promise<Ticket[] | null> {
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
      author: i.user?.login ?? '',
      assignees: (i.assignees ?? []).map((a: { login: string }) => a.login),
      milestone: i.milestone?.title ?? null,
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

const PULLS_QUERY = `query($owner: String!, $repo: String!, $after: String) {
  repository(owner: $owner, name: $repo) {
    pullRequests(states: OPEN, first: 100, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes { number url isDraft closingIssuesReferences(first: 25) { nodes { number } } }
    }
  }
}`;

/**
 * The open pull requests of a repo, keyed by the issue each one closes (D-22). `null` when the token cannot
 * read pull requests: the GitHub App then needs the Pull requests (read) permission. Other errors throw.
 */
export async function openPullsByIssue(owner: string, repo: string, token: string): Promise<Record<number, TicketPull> | null> {
  const pulls: PullNode[] = [];
  let after: string | null = null;
  do {
    const res = await github('/graphql', token, { method: 'POST', cache: 'no-store', body: JSON.stringify({ query: PULLS_QUERY, variables: { owner, repo, after } }) });
    if (noIssueAccess(res) || res.status === 401) return null;
    const body = await json(res, 'Failed to read pull requests');
    // GraphQL answers 200 with FORBIDDEN or NOT_FOUND errors when the token cannot read pull requests.
    if (body.errors?.some((e: { type?: string }) => e.type === 'FORBIDDEN' || e.type === 'NOT_FOUND')) return null;
    if (body.errors?.length) throw new Error(`Failed to read pull requests: ${body.errors[0].message}`);
    const page = body.data.repository.pullRequests;
    pulls.push(...page.nodes);
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  return pullsByIssue(pulls);
}

/**
 * A token that can read the pull requests of `owner/repo`, and what `also` names. Apart from the issues token, so a missing
 * permission hides only the PRs.
 */
export async function requirePullsToken(owner: string, repo: string, also: Record<string, 'read'> = {}, invitedAction = false): Promise<string> {
  const repoToken = await requireRepoToken(owner, repo, invitedAction); // the access check
  if (!isAppMode()) return repoToken;
  // A GraphQL query that reads more than pull requests needs those permissions too: GitHub answers
  // "Resource not accessible by integration" for a field the token cannot read.
  return createAppInstallationToken(owner, repo, { ...also, pull_requests: 'read', metadata: 'read' });
}
