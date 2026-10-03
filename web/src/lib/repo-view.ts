import 'server-only';
import { cache } from 'react';
import { requireRepoToken } from './auth';
import { branchOptions, branchSha, listBranches } from './branches';
import type { BranchView } from './branch-view';
import { branchDiff } from './map-diff';
import { defaultBranchOf, loadMapAt, loadMapFromGitHub, type LoadedMap } from './map-service';

/**
 * Loads a repo's map with full authorization checks.
 * Wrapped in React cache() so it runs once per request.
 * 
 * Every page.tsx under web/src/app/r/[owner]/[repo]/ must call this.
 * Layouts must NOT be the authz point because Next doesn't re-run them
 * when navigating between sibling pages.
 * 
 * Server actions (packFeature) keep their own checks.
 */
export const loadRepoView = cache(async (owner: string, repo: string): Promise<LoadedMap & { token: string; branchView: BranchView }> => {
  const token = await requireRepoToken(owner, repo);
  const defaultBranch = await defaultBranchOf(owner, repo, token);
  // Each head sha is asked for once: the shown branch's lookup and the base both need the default branch's.
  const shas = new Map<string, Promise<string | null>>();
  const lookup = (b: string) => shas.get(b) ?? shas.set(b, branchSha(owner, repo, b, token)).get(b)!;
  // None of these needs the shown branch's map, so they start together with it.
  const listing = listBranches(owner, repo, token, defaultBranch);
  // The difference is always from the default branch: production. On it, this is the same (shared) read as the map.
  // Without a sha the read is not shared, so it waits until it is needed.
  const base = lookup(defaultBranch).then(sha => (sha ? loadMapAt(owner, repo, token, defaultBranch, sha) : null));
  // Awaited below; if the map load throws first, these must not be unhandled rejections.
  listing.catch(() => {});
  base.catch(() => {});
  const loaded = await loadMapFromGitHub(owner, repo, token, defaultBranch, lookup);
  const { branch } = loaded;
  const [options, diff] = await Promise.all([
    listing.then(list => branchOptions(owner, repo, list, branch)),
    branch === defaultBranch
      ? undefined
      : base.then(b => b ?? loadMapAt(owner, repo, token, defaultBranch, null)).then(b => branchDiff(b.map, loaded.map)),
  ]);
  const branchView: BranchView = { current: branch, defaultBranch, ...options, ...(diff && { diff }) };
  // The token is returned so a page can make more reads (follow-up issues) without asking GitHub for another.
  return { ...loaded, token, branchView };
});
