import 'server-only';
import { loadMap, validate, type AppMap } from '@appmap/core';
import { github, githubConditional, json, repoPath } from './github';
import { GitHubFS } from './github-fs';
import { ttlCache } from './ttl-cache';

const MINUTE = 60 * 1000;
// Keyed by commit sha, so entries never go stale; the TTL and size cap only bound memory.
const maps = ttlCache<LoadedMap>(100);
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

/** The commit sha at the tip of `branch`, or null when there is no such branch. Conditional: an unchanged branch costs no rate limit. */
async function branchSha(owner: string, repo: string, branch: string, token: string): Promise<string | null> {
  const path = `${repoPath(owner, repo)}/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`;
  return (await githubConditional<{ object: { sha: string } }>(path, token, 'Failed to read branch'))?.object.sha ?? null;
}

export async function loadMapFromGitHub(owner: string, repo: string, token: string): Promise<LoadedMap> {
  const defaultBranch = await defaultBranches(`${token}:${owner.toLowerCase()}/${repo.toLowerCase()}`, 10 * MINUTE, async () =>
    (await json(await github(repoPath(owner, repo), token), 'Failed to get repo info')).default_branch);
  // Use the preferred branch only when this repo has it; every other repo reads its default branch.
  const preferred = preferredBranch();
  const preferredSha = preferred && preferred !== defaultBranch ? await branchSha(owner, repo, preferred, token) : null;
  const branch = preferredSha ? preferred! : defaultBranch;
  // Without a sha there's no stable snapshot: read the branch and don't cache.
  const sha = preferredSha ?? (await branchSha(owner, repo, branch, token));

  const load = async (): Promise<LoadedMap> => {
    const map = await loadMap(new GitHubFS({ owner, repo, ref: sha ?? branch, token }), '.map');
    const validationResult = validate(map);
    return { map, warnings: flattenValidationResult(validationResult), sha: sha ?? branch, repo: `${owner}/${repo}`, branch, otherBranch: branch !== defaultBranch ? branch : undefined };
  };
  return sha ? maps(`${owner}/${repo}@${sha}`.toLowerCase(), 5 * MINUTE, load) : load();
}
