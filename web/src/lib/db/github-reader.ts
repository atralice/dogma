import 'server-only';
import { githubAll, repoPath } from '../github';
import { createAppInstallationToken, isAppMode, listAppInstallations, listInstallationRepos } from '../github-app';
import type { GitHubPull } from './pulls';
import type { GitHubReader } from './rebuild';

const split = (fullName: string) => fullName.split('/') as [string, string];

/** Reads GitHub as the AppMap GitHub App: each repo with a read-only token for that repo. */
export function appReader(): GitHubReader {
  if (!isAppMode()) throw new Error('The rebuild reads GitHub as the GitHub App: set GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY.');
  const token = (fullName: string, permissions: Record<string, 'read'>) => createAppInstallationToken(...split(fullName), { ...permissions, metadata: 'read' });
  return {
    async repos() {
      const installs = await listAppInstallations();
      const lists = await Promise.all(installs.map((i) => listInstallationRepos(i.installationId)));
      return lists.flat().map((r) => `${r.owner}/${r.repo}`);
    },
    async pulls(fullName) {
      const path = `${repoPath(...split(fullName))}/pulls?state=all&sort=created&direction=desc`;
      return githubAll<GitHubPull>(path, await token(fullName, { pull_requests: 'read' }), 'Failed to read pull requests');
    },
  };
}
