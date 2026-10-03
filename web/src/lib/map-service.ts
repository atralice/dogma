import 'server-only';
import { loadMap, validate, type AppMap } from '@appmap/core';
import { cookies } from 'next/headers';
import { github, json } from './github';
import { GitHubFS } from './github-fs';
import { BRANCH_COOKIE, resolveBranch } from './branch-view';
import { branchSha } from './branches';

// Keyed by commit sha, so entries never go stale; the TTL and size cap only bound memory.
const cache = new Map<string, { loaded: { map: AppMap; warnings: string[] }; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000;

export interface LoadedMap {
  map: AppMap;
  /** `validate()` output: load errors plus schema problems, shown as warnings. */
  warnings: string[];
  sha: string;
  repo: string;
  /** The branch the map was read from. */
  branch: string;
  /** The repo's default branch: production. */
  defaultBranch: string;
}

function flattenValidationResult(result: { errors: string[]; warnings: string[] }): string[] {
  return [...result.errors, ...result.warnings];
}

/**
 * The branch a deploy prefers: `APPMAP_MAP_BRANCH`, or the branch Railway built this deploy from.
 * A pull request preview of AppMap then shows the maps on its own branch. Production builds the default branch.
 */
const preferredBranch = () => process.env.APPMAP_MAP_BRANCH || process.env.RAILWAY_GIT_BRANCH || undefined;

/** The branch the user picked for this repo (the cookie's path scopes it to the repo). */
async function pickedBranch(): Promise<string | undefined> {
  return (await cookies()).get(BRANCH_COOKIE)?.value || undefined;
}

/** The map at one ref. Without a sha there's no stable snapshot: read the branch and don't cache. */
export async function loadMapAt(owner: string, repo: string, token: string, branch: string, sha: string | null): Promise<{ map: AppMap; warnings: string[] }> {
  const key = `${owner}/${repo}@${sha}`;
  const cached = sha ? cache.get(key) : undefined;
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) return cached.loaded;

  const map = await loadMap(new GitHubFS({ owner, repo, ref: sha ?? branch, token }), '.map');
  const loaded = { map, warnings: flattenValidationResult(validate(map)) };
  if (sha) {
    cache.set(key, { loaded, timestamp: Date.now() });
    if (cache.size > 100) cache.delete(cache.keys().next().value!); // Map keeps insertion order: oldest first
  }
  return loaded;
}

/** The map of the branch the user picked, else the deploy's preferred branch, else the default branch. */
export async function loadMapFromGitHub(owner: string, repo: string, token: string): Promise<LoadedMap> {
  const { default_branch: defaultBranch } = await json(await github(`/repos/${owner}/${repo}`, token), 'Failed to get repo info');
  // A branch this repo does not have (deleted after merge, or another repo's preview branch) falls back.
  const { branch, sha } = await resolveBranch([await pickedBranch(), preferredBranch()], defaultBranch, b => branchSha(owner, repo, b, token));
  const { map, warnings } = await loadMapAt(owner, repo, token, branch, sha);
  return { map, warnings, sha: sha ?? branch, repo: `${owner}/${repo}`, branch, defaultBranch };
}
