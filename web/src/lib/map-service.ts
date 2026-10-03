import 'server-only';
import { loadMap, validate, type AppMap } from '@appmap/core';
import { cookies } from 'next/headers';
import { github, json } from './github';
import { GitHubFS } from './github-fs';
import { BRANCH_COOKIE, resolveBranch } from './branch-view';
import { branchSha } from './branches';

// Keyed by commit sha, so entries never go stale; the TTL and size cap only bound memory.
// It holds the promise, so two loads of one sha in the same moment (a branch view and its base) share one read.
const cache = new Map<string, { loaded: Promise<{ map: AppMap; warnings: string[] }>; timestamp: number }>();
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
export function loadMapAt(owner: string, repo: string, token: string, branch: string, sha: string | null): Promise<{ map: AppMap; warnings: string[] }> {
  const key = `${owner}/${repo}@${sha}`;
  const cached = sha ? cache.get(key) : undefined;
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) return cached.loaded;

  const loaded = loadMap(new GitHubFS({ owner, repo, ref: sha ?? branch, token }), '.map').then(map => ({ map, warnings: flattenValidationResult(validate(map)) }));
  if (sha) {
    cache.set(key, { loaded, timestamp: Date.now() });
    loaded.catch(() => cache.delete(key)); // a failed read is not kept
    if (cache.size > 100) cache.delete(cache.keys().next().value!); // Map keeps insertion order: oldest first
  }
  return loaded;
}

export async function defaultBranchOf(owner: string, repo: string, token: string): Promise<string> {
  return (await json(await github(`/repos/${owner}/${repo}`, token), 'Failed to get repo info')).default_branch;
}

/**
 * The map of the branch the user picked, else the deploy's preferred branch, else the default branch.
 * `lookup` gives a branch's head sha; pass a shared one so a sha is asked for once per request.
 */
export async function loadMapFromGitHub(
  owner: string,
  repo: string,
  token: string,
  defaultBranch?: string,
  lookup: (branch: string) => Promise<string | null> = b => branchSha(owner, repo, b, token)
): Promise<LoadedMap> {
  defaultBranch ??= await defaultBranchOf(owner, repo, token);
  // A branch this repo does not have (deleted after merge, or another repo's preview branch) falls back.
  const { branch, sha } = await resolveBranch([await pickedBranch(), preferredBranch()], defaultBranch, lookup);
  const { map, warnings } = await loadMapAt(owner, repo, token, branch, sha);
  return { map, warnings, sha: sha ?? branch, repo: `${owner}/${repo}`, branch, defaultBranch };
}
