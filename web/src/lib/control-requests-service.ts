import 'server-only';
import { github, githubAll, repoPath } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import { parseControlIssue, type ControlRequest } from './control-requests';

/**
 * The stakeholder's control requests that wait for the developer's agent: open issues that AppMap opened (#95). Read
 * from GitHub when the page shows; nothing is stored. Null when the App cannot read issues. The caller has already
 * checked access to the repo.
 */
export async function loadControlRequests(owner: string, repo: string): Promise<ControlRequest[] | null> {
  if (!isAppMode()) return null;
  try {
    const token = await createAppInstallationToken(owner, repo, { issues: 'read', metadata: 'read' });
    const probe = await github(`${repoPath(owner, repo)}/issues?state=open&per_page=1`, token, { cache: 'no-store' });
    if (!probe.ok) return null;
    const issues = await githubAll<any>(`${repoPath(owner, repo)}/issues?state=open&sort=created&direction=asc`, token, 'Failed to read issues');
    return issues.filter((i) => !i.pull_request).map(parseControlIssue).filter((r): r is ControlRequest => r !== null);
  } catch (error) {
    console.warn(`Control requests of ${owner}/${repo}: ${(error as Error).message}`);
    return null;
  }
}
