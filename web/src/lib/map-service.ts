import 'server-only';
import { loadMap, validate, type AppMap } from '@appmap/core';
import { github, json } from './github';
import { GitHubFS } from './github-fs';

// Keyed by commit sha, so entries never go stale; the TTL and size cap only bound memory.
const cache = new Map<string, { loaded: LoadedMap; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000;

export interface LoadedMap {
  map: AppMap;
  /** `validate()` output: load errors plus schema problems, shown as warnings. */
  warnings: string[];
  sha: string;
  repo: string;
  /** The branch the map was read from. */
  branch: string;
  /** Set when that is not the repo's default branch, e.g. on a pull request preview. */
  otherBranch?: string;
}

function flattenValidationResult(result: { errors: string[]; warnings: string[] }): string[] {
  return [...result.errors, ...result.warnings];
}

/**
 * The branch a deploy prefers: `APPMAP_MAP_BRANCH`, or the branch Railway built this deploy from.
 * A pull request preview of AppMap then shows the maps on its own branch. Production builds the default branch.
 */
const preferredBranch = () => process.env.APPMAP_MAP_BRANCH || process.env.RAILWAY_GIT_BRANCH || undefined;

export async function loadMapFromGitHub(owner: string, repo: string, token: string): Promise<LoadedMap> {
  const { default_branch: defaultBranch } = await json(await github(`/repos/${owner}/${repo}`, token), 'Failed to get repo info');
  // Use the preferred branch only when this repo has it; every other repo reads its default branch.
  const preferred = preferredBranch();
  const preferredRef = preferred && preferred !== defaultBranch
    ? await github(`/repos/${owner}/${repo}/git/ref/heads/${preferred.split('/').map(encodeURIComponent).join('/')}`, token)
    : null;
  const branch = preferredRef?.ok ? preferred! : defaultBranch;
  const ref = preferredRef?.ok ? preferredRef : await github(`/repos/${owner}/${repo}/git/ref/heads/${branch}`, token);
  // Without a sha there's no stable snapshot: read the branch and don't cache.
  const sha: string | null = ref.ok ? (await ref.json()).object.sha : null;
  const key = `${owner}/${repo}@${sha}`;

  const cached = sha ? cache.get(key) : undefined;
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) return cached.loaded;

  const fs = new GitHubFS({ owner, repo, ref: sha ?? branch, token });
  const map = await loadMap(fs, '.map');
  const validationResult = validate(map);
  const loaded = { map, warnings: flattenValidationResult(validationResult), sha: sha ?? branch, repo: `${owner}/${repo}`, branch, otherBranch: branch !== defaultBranch ? branch : undefined };

  if (sha) {
    cache.set(key, { loaded, timestamp: Date.now() });
    if (cache.size > 100) cache.delete(cache.keys().next().value!); // Map keeps insertion order: oldest first
  }
  return loaded;
}
