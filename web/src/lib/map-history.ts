import 'server-only';
import { loadMap } from '@appmap/core';
import { github, json, repoPath } from './github';
import { GitHubFS } from './github-fs';
import { buildGlanceHistory, HISTORY_POINTS, type GlanceHistory, type MapSnapshot } from './glance-history';
import type { LoadedMap } from './map-service';

// Git objects never change, so this cache only bounds memory. File contents are cached by GitHubFS, by blob sha.
const histories = new Map<string, Promise<GlanceHistory | null>>();
const MAX_HISTORIES = 100;

async function snapshot(owner: string, repo: string, sha: string, at: string, token: string): Promise<MapSnapshot> {
  return { sha, at, map: await loadMap(new GitHubFS({ owner, repo, ref: sha, token }), '.map') };
}

/**
 * The Repo Glance numbers at the last commits that changed `.map/` on the branch the map was read
 * from. Null when GitHub cannot give the history: the page then shows the numbers with no trend.
 */
export function loadGlanceHistory(owner: string, repo: string, token: string, loaded: LoadedMap): Promise<GlanceHistory | null> {
  const key = `${owner}/${repo}@${loaded.sha}`;
  let history = histories.get(key);
  if (!history) {
    history = (async () => {
      const branch = encodeURIComponent(loaded.branch);
      const commits: Array<{ sha: string; commit: { committer: { date: string } } }> = await json(
        await github(`${repoPath(owner, repo)}/commits?sha=${branch}&path=.map&per_page=${HISTORY_POINTS}`, token),
        'Failed to list map commits'
      );
      const snapshots = await Promise.all(
        commits.map(c => snapshot(owner, repo, c.sha, c.commit.committer.date, token).catch(() => null))
      );
      const current = { sha: loaded.sha, at: new Date().toISOString(), map: loaded.map };
      return buildGlanceHistory(snapshots.filter((s): s is MapSnapshot => s !== null), current);
    })().catch(error => {
      console.error(`Glance history for ${owner}/${repo}:`, error);
      histories.delete(key);
      return null;
    });
    histories.set(key, history);
    if (histories.size > MAX_HISTORIES) histories.delete(histories.keys().next().value!);
  }
  return history;
}
