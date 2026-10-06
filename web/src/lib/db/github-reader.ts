import 'server-only';
import { loadMap, type AppMap } from '@appmap/core';
import { github, githubAll, json, repoPath } from '../github';
import { createAppInstallationToken, isAppMode, listAppInstallations, listInstallationRepos } from '../github-app';
import { GitHubFS } from '../github-fs';
import { MINUTE, ttlCache } from '../ttl-cache';
import type { GitHubPull } from './pulls';
import type { GitHubReader } from './rebuild';
import type { CommitInfo, ReviewInfo } from './sync';
import { actionsNamesFrom } from './secret-names';

const split = (fullName: string) => fullName.split('/') as [string, string];

// A map at a commit never changes: keep a few, so a push of several commits reads each map once.
const maps = ttlCache<AppMap>(50);

/** Reads GitHub as the AppMap GitHub App: each repo with a read-only token for that repo. */
export function appReader(): GitHubReader {
  if (!isAppMode()) throw new Error('The GitHub sync reads GitHub as the GitHub App: set GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY.');
  const token = (fullName: string) => createAppInstallationToken(...split(fullName), { contents: 'read', pull_requests: 'read', metadata: 'read' });
  const path = (fullName: string) => repoPath(...split(fullName));
  return {
    async repos() {
      const installs = await listAppInstallations();
      const lists = await Promise.all(installs.map((i) => listInstallationRepos(i.installationId)));
      return lists.flat().map((r) => `${r.owner}/${r.repo}`);
    },
    async pulls(fullName) {
      return githubAll<GitHubPull>(`${path(fullName)}/pulls?state=all&sort=created&direction=desc`, await token(fullName), 'Failed to read pull requests');
    },
    async openPulls(fullName) {
      return githubAll<GitHubPull>(`${path(fullName)}/pulls?state=open&sort=created&direction=desc`, await token(fullName), 'Failed to read pull requests');
    },
    async pullFiles(fullName, number) {
      const files = await githubAll<{ filename: string; previous_filename?: string }>(`${path(fullName)}/pulls/${number}/files`, await token(fullName), 'Failed to read pull request files');
      return files.flatMap((f) => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename]));
    },
    async pullFirstCommitAt(fullName, number) {
      // The first page lists the oldest commits first.
      const res = await github(`${path(fullName)}/pulls/${number}/commits?per_page=1`, await token(fullName));
      const commits = await json<Array<{ commit: { author: { date: string } | null } }>>(res, 'Failed to read pull request commits');
      return commits[0]?.commit.author?.date ?? null;
    },
    async pullReviews(fullName, number) {
      return githubAll<ReviewInfo>(`${path(fullName)}/pulls/${number}/reviews`, await token(fullName), 'Failed to read reviews');
    },
    async compareFiles(fullName, base, head) {
      const res = await github(`${path(fullName)}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`, await token(fullName));
      if (res.status === 404) return null;
      const { files } = await json<{ files?: Array<{ filename: string; previous_filename?: string }> }>(res, 'Failed to compare commits');
      // GitHub lists at most 300 files in a compare: a longer list may hide a change, so it reads as unknown.
      if ((files ?? []).length >= 300) return null;
      return (files ?? []).flatMap((f) => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename]));
    },
    async mapAt(fullName, sha) {
      const [owner, repo] = split(fullName);
      return maps(`${fullName}@${sha}`, 10 * MINUTE, async () => loadMap(new GitHubFS({ owner, repo, ref: sha, token: await token(fullName) }), '.map'));
    },
    async commitPulls(fullName, sha) {
      const pulls = await json<Array<{ number: number; merged_at: string | null }>>(await github(`${path(fullName)}/commits/${sha}/pulls`, await token(fullName)), 'Failed to read the pull requests of a commit');
      return pulls.filter((p) => p.merged_at).map((p) => p.number);
    },
    async commitFiles(fullName, sha) {
      const commit = await json<{ files?: Array<{ filename: string }> }>(await github(`${path(fullName)}/commits/${sha}`, await token(fullName)), 'Failed to read a commit');
      return (commit.files ?? []).map((f) => f.filename);
    },
    async actionsNames(fullName) {
      // Its own token: only these two permissions, read only.
      const t = await createAppInstallationToken(...split(fullName), { secrets: 'read', actions_variables: 'read', metadata: 'read' });
      // Every page: a variables page holds at most 30 names.
      const [secrets, variables] = await Promise.all([
        githubAll<any>(`${path(fullName)}/actions/secrets`, t, 'Failed to read secret names', 'secrets'),
        githubAll<any>(`${path(fullName)}/actions/variables`, t, 'Failed to read variable names', 'variables'),
      ]);
      // The variables answer has values: only the names leave this line.
      return actionsNamesFrom({ secrets }, { variables });
    },
    async defaultCommits(fullName, since) {
      const t = await token(fullName);
      const { default_branch } = await json<{ default_branch: string }>(await github(path(fullName), t), 'Failed to get repo info');
      const commits = await githubAll<any>(`${path(fullName)}/commits?sha=${encodeURIComponent(default_branch)}&since=${encodeURIComponent(since)}`, t, 'Failed to read commits');
      return commits.map((c): CommitInfo => ({ sha: c.sha, at: c.commit.author.date, author: c.author?.login ?? null }));
    },
  };
}
