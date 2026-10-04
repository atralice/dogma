import 'server-only';
import { loadMap } from '@appmap/core';
import { github, json } from './github';
import { buildGlanceHistory, HISTORY_POINTS, treeFS, type GlanceHistory, type MapSnapshot } from './glance-history';
import type { LoadedMap } from './map-service';

// Git objects never change, so both caches only bound memory.
const blobs = new Map<string, Promise<string>>();
const histories = new Map<string, Promise<GlanceHistory | null>>();
const MAX_BLOBS = 5000;
const MAX_HISTORIES = 100;

function blob(owner: string, repo: string, sha: string, token: string): Promise<string> {
  let content = blobs.get(sha);
  if (!content) {
    content = github(`/repos/${owner}/${repo}/git/blobs/${sha}`, token)
      .then(res => json(res, `Failed to read blob ${sha}`))
      .then(b => Buffer.from(b.content, 'base64').toString('utf-8'));
    // A failed read must not stay in the cache.
    content.catch(() => blobs.delete(sha));
    blobs.set(sha, content);
    if (blobs.size > MAX_BLOBS) blobs.delete(blobs.keys().next().value!);
  }
  return content;
}

async function snapshot(owner: string, repo: string, sha: string, at: string, token: string): Promise<MapSnapshot> {
  const tree = await json(await github(`/repos/${owner}/${repo}/git/trees/${sha}:.map?recursive=1`, token), `Failed to read .map at ${sha}`);
  const shas = new Map<string, string>(
    (tree.tree as Array<{ path: string; type: string; sha: string }>).filter(e => e.type === 'blob').map(e => [`.map/${e.path}`, e.sha])
  );
  const fs = treeFS([...shas.keys()], path => blob(owner, repo, shas.get(path)!, token));
  return { sha, at, map: await loadMap(fs, '.map') };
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
        await github(`/repos/${owner}/${repo}/commits?sha=${branch}&path=.map&per_page=${HISTORY_POINTS}`, token),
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
