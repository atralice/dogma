import 'server-only';
import { loadMap } from '@appmap/core';
import { github, json } from './github';
import { buildGlanceHistory, fromCommitActivity, HISTORY_POINTS, limiter, treeFS, type ActivityDay, type GlanceHistory, type MapSnapshot } from './glance-history';
import type { LoadedMap } from './map-service';

// Git objects never change, so both caches only bound memory.
const blobs = new Map<string, Promise<string>>();
const histories = new Map<string, Promise<GlanceHistory | null>>();
const MAX_BLOBS = 5000;
const MAX_HISTORIES = 100;
// History reads share one queue per server, so a cold load stays well under GitHub's limit of about 100 requests at once.
const queue = limiter(16);

function blob(owner: string, repo: string, sha: string, token: string): Promise<string> {
  let content = blobs.get(sha);
  if (!content) {
    content = queue(() => github(`/repos/${owner}/${repo}/git/blobs/${sha}`, token).then(res => json(res, `Failed to read blob ${sha}`)))
      .then(b => Buffer.from(b.content, 'base64').toString('utf-8'));
    // A failed read must not stay in the cache.
    content.catch(() => blobs.delete(sha));
    blobs.set(sha, content);
    if (blobs.size > MAX_BLOBS) blobs.delete(blobs.keys().next().value!);
  }
  return content;
}

async function snapshot(owner: string, repo: string, sha: string, at: string, token: string): Promise<MapSnapshot> {
  const tree = await queue(async () => json(await github(`/repos/${owner}/${repo}/git/trees/${sha}:.map?recursive=1`, token), `Failed to read .map at ${sha}`));
  const shas = new Map<string, string>(
    (tree.tree as Array<{ path: string; type: string; sha: string }>).filter(e => e.type === 'blob').map(e => [`.map/${e.path}`, e.sha])
  );
  // loadMap turns a failed read into a load error; remember it, so a GitHub failure is not taken for a broken map.
  let readFailed: unknown;
  const fs = treeFS([...shas.keys()], path =>
    blob(owner, repo, shas.get(path)!, token).catch(error => {
      readFailed ??= error;
      throw error;
    })
  );
  const map = await loadMap(fs, '.map');
  if (readFailed) throw readFailed;
  return { sha, at, map };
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
      const loadedAll = snapshots.filter((s): s is MapSnapshot => s !== null);
      // Show what loaded, but do not keep an incomplete history: the next visit asks again for the rest.
      // (A commit whose map is broken loads fine here; buildGlanceHistory skips it for good.)
      if (loadedAll.length < snapshots.length) histories.delete(key);
      const current = { sha: loaded.sha, at: new Date().toISOString(), map: loaded.map };
      return buildGlanceHistory(loadedAll, current);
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

const activities = new Map<string, { days: Promise<ActivityDay[] | null>; at: number }>();
const ACTIVITY_TTL = 60 * 60 * 1000;

/**
 * Commits per day on the default branch for the last 52 weeks, from GitHub's commit activity
 * statistics (one call). GitHub answers 202 while it counts; then this asks again a few times.
 * Null when there are no numbers yet: the page shows no calendar.
 */
export function loadActivity(owner: string, repo: string, token: string): Promise<ActivityDay[] | null> {
  const key = `${owner}/${repo}`;
  const cached = activities.get(key);
  if (cached && Date.now() - cached.at < ACTIVITY_TTL) return cached.days;
  const days = (async () => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await github(`/repos/${owner}/${repo}/stats/commit_activity`, token);
      if (res.status === 202) {
        await new Promise(done => setTimeout(done, 1500));
        continue;
      }
      return fromCommitActivity(await json(res, 'Failed to read commit activity'), new Date());
    }
    return null;
  })().catch(error => {
    console.error(`Commit activity for ${key}:`, error);
    return null;
  });
  // Keep a result; forget a miss so the next load asks again.
  activities.set(key, { days, at: Date.now() });
  days.then(d => d === null && activities.delete(key));
  if (activities.size > MAX_HISTORIES) activities.delete(activities.keys().next().value!);
  return days;
}
