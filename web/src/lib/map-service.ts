import 'server-only';
import { validate, type AppMap } from '@appmap/core';
import { github, json, repoPath } from './github';
import { loadRepoMap } from './github-fs';
import { resolveBranch } from './branch-name';
import { MINUTE, ttlCache } from './ttl-cache';

// Keyed by commit sha, so the map itself never goes stale; the TTL and size cap bound memory. The decisions of a repo
// with a blueprint come from another branch, so they can be up to the TTL late.
// It holds the promise, so two loads of one sha in the same moment share one read.
const maps = ttlCache<{ map: AppMap; warnings: string[] }>(100);
// A repo's default branch rarely changes. Keyed by token too: in OAuth mode the repo call is the access check.
const defaultBranches = ttlCache<string>(1000);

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

/** The head sha of `branch`, or null when the repo has no such branch (or it cannot be read). */
export async function branchSha(owner: string, repo: string, branch: string, token: string): Promise<string | null> {
  const res = await github(`${repoPath(owner, repo)}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`, token);
  return res.ok ? ((await res.json())?.object?.sha ?? null) : null;
}

/** The map at one ref. Without a sha there's no stable snapshot: read the branch and don't cache. */
export function loadMapAt(owner: string, repo: string, token: string, branch: string, sha: string | null): Promise<{ map: AppMap; warnings: string[] }> {
  const load = () => loadRepoMap({ owner, repo, ref: sha ?? branch, token }).then(map => ({ map, warnings: flattenValidationResult(validate(map)) }));
  return sha ? maps(`${owner}/${repo}@${sha}`.toLowerCase(), 5 * MINUTE, load) : load();
}

/** The repo's default branch, kept 10 min. */
export function defaultBranchOf(owner: string, repo: string, token: string): Promise<string> {
  return defaultBranches(`${token}:${owner.toLowerCase()}/${repo.toLowerCase()}`, 10 * MINUTE, async () =>
    (await json(await github(repoPath(owner, repo), token), 'Failed to get repo info')).default_branch);
}

/**
 * The map of the deploy's preferred branch (a pull request preview), else the default branch.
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
  const { branch, sha } = await resolveBranch([preferredBranch()], defaultBranch, lookup);
  const { map, warnings } = await loadMapAt(owner, repo, token, branch, sha);
  return { map, warnings, sha: sha ?? branch, repo: `${owner}/${repo}`, branch, defaultBranch };
}
