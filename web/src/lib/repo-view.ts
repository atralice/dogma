import 'server-only';
import { cache } from 'react';
import { requireRepoToken } from './auth';
import { loadBranches, branchSha } from './branches';
import type { BranchView } from './branch-view';
import { branchDiff } from './map-diff';
import { loadMapAt, loadMapFromGitHub, type LoadedMap } from './map-service';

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
  const loaded = await loadMapFromGitHub(owner, repo, token);
  const { branch, defaultBranch } = loaded;
  // On another branch, the difference is always from the default branch: production.
  const [list, base] = await Promise.all([
    loadBranches(owner, repo, token, defaultBranch, branch),
    branch === defaultBranch ? null : branchSha(owner, repo, defaultBranch, token).then(sha => loadMapAt(owner, repo, token, defaultBranch, sha)),
  ]);
  const diff = base ? branchDiff(base.map, loaded.map) : undefined;
  const branchView: BranchView = { current: branch, defaultBranch, ...list, ...(diff && { diff }) };
  // The token is returned so a page can make more reads (follow-up issues) without asking GitHub for another.
  return { ...loaded, token, branchView };
});
