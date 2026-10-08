import { execFileSync } from 'child_process';
import type { AppMap } from '@appmap/core';
import type { GitHubPull } from '@/lib/db/pulls';
import type { GitHubReader } from '@/lib/db/rebuild';
import type { CommitInfo, ReviewInfo } from '@/lib/db/sync';
import { actionsNamesFrom } from '@/lib/db/secret-names';

// For `--sync`: the GitHub sync's reader over the `gh` CLI, with the developer's own login, so the preview shows real
// pull requests and commits. Only the `limit` newest pull requests, to keep the preview quick.

const api = (path: string, paginate = false, tries = 3): any => {
  try {
    const out = execFileSync('gh', ['api', ...(paginate ? ['--paginate', '--slurp'] : []), path], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 << 20 });
    const body = JSON.parse(out);
    return paginate ? body.flat() : body;
  } catch (error) {
    // GitHub sometimes fails one call of hundreds: try again before the preview gives up.
    if (tries > 1) return api(path, paginate, tries - 1);
    throw error;
  }
};

export function ghReader(fullName: string, mapAt: (sha: string) => Promise<AppMap>, limit: number): GitHubReader {
  let pulls: GitHubPull[] | undefined;
  return {
    async repos() {
      return [fullName];
    },
    async pulls() {
      pulls ??= api(`repos/${fullName}/pulls?state=all&sort=created&direction=desc&per_page=${Math.min(limit, 100)}`).slice(0, limit);
      return pulls!;
    },
    async openPulls() {
      return api(`repos/${fullName}/pulls?state=open&per_page=100`, true);
    },
    async pullFiles(_, n) {
      return api(`repos/${fullName}/pulls/${n}/files?per_page=100`, true).flatMap((f: any) => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename]));
    },
    async pullCommits(_, n) {
      return api(`repos/${fullName}/pulls/${n}/commits?per_page=100`, true).map((c: any) => ({ sha: c.sha, at: c.commit.author?.date ?? null }));
    },
    async pullReviews(_, n): Promise<ReviewInfo[]> {
      return api(`repos/${fullName}/pulls/${n}/reviews?per_page=100`, true);
    },
    mapAt: (_, sha) => mapAt(sha),
    async commitPulls(_, sha) {
      return api(`repos/${fullName}/commits/${sha}/pulls`).filter((p: any) => p.merged_at).map((p: any) => p.number);
    },
    async commitFiles(_, sha) {
      return (api(`repos/${fullName}/commits/${sha}`).files ?? []).map((f: any) => f.filename);
    },
    async actionsNames() {
      // `--slurp` gives every page; a variables page holds at most 30 names.
      const pages = (path: string, key: string) => api(path, true).flatMap((page: any) => page[key] ?? []);
      return actionsNamesFrom({ secrets: pages(`repos/${fullName}/actions/secrets?per_page=100`, 'secrets') }, { variables: pages(`repos/${fullName}/actions/variables?per_page=30`, 'variables') });
    },
    async defaultCommits(_, since): Promise<CommitInfo[]> {
      const branch = api(`repos/${fullName}`).default_branch;
      return api(`repos/${fullName}/commits?sha=${encodeURIComponent(branch)}&since=${encodeURIComponent(since)}&per_page=100`, true).map((c: any) => ({ sha: c.sha, at: c.commit.author.date, author: c.author?.login ?? null }));
    },
  };
}
