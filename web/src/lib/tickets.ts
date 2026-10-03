import 'server-only';
import { requireRepoToken, requireUser } from './auth';
import { github, json } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import type { Ticket } from './ticket-prompt';

/** How many open issues the Tickets page shows: the most recently updated first. */
const TICKET_LIMIT = 100;

/**
 * The open issues of a repo, as tickets. Pull requests are left out. `null` when the token cannot read
 * issues: the GitHub App then needs the Issues (read) permission.
 */
export async function openTickets(owner: string, repo: string, token: string): Promise<Ticket[] | null> {
  const res = await github(`/repos/${owner}/${repo}/issues?state=open&sort=updated&per_page=${TICKET_LIMIT}`, token, { cache: 'no-store' });
  // 410: the repo has issues turned off.
  if (res.status === 403 || res.status === 404 || res.status === 410) return null;
  const issues = await json<any[]>(res, 'Failed to read issues');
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
  if (!isAppMode()) return requireRepoToken(owner, repo);
  // GitHub refuses (422) a token narrowed to a repo outside the installation, so this needs no other repo check.
  await requireUser();
  return createAppInstallationToken(owner, repo, { issues: 'read', metadata: 'read' });
}
