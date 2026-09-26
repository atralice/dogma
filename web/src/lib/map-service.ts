import { loadMap, type AppMap } from '@appmap/core';
import { github, json } from './github';
import { GitHubFS } from './github-fs';

// Keyed by commit sha, so entries never go stale; the TTL and size cap only bound memory.
const cache = new Map<string, { map: AppMap; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000;

export interface LoadedMap {
  map: AppMap;
  sha: string;
  repo: string;
}

export async function loadMapFromGitHub(owner: string, repo: string, token: string): Promise<LoadedMap> {
  const { default_branch: branch } = await json(await github(`/repos/${owner}/${repo}`, token), 'Failed to get repo info');
  const ref = await github(`/repos/${owner}/${repo}/git/ref/heads/${branch}`, token);
  const sha: string = ref.ok ? (await ref.json()).object.sha : branch;
  const key = `${owner}/${repo}@${sha}`;

  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return { map: cached.map, sha, repo: `${owner}/${repo}` };
  }

  const map = await loadMap(new GitHubFS({ owner, repo, ref: branch, token }), '.map');
  cache.set(key, { map, timestamp: Date.now() });
  if (cache.size > 100) cache.delete(cache.keys().next().value!); // Map keeps insertion order: oldest first

  return { map, sha, repo: `${owner}/${repo}` };
}
