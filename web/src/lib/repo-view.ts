import 'server-only';
import { cache } from 'react';
import { requireRepoToken } from './auth';
import { loadMapFromGitHub, type LoadedMap } from './map-service';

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
export const loadRepoView = cache(async (owner: string, repo: string): Promise<LoadedMap & { token: string }> => {
  const token = await requireRepoToken(owner, repo);
  // The token is returned so a page can make more reads (follow-up issues) without asking GitHub for another.
  return { ...(await loadMapFromGitHub(owner, repo, token)), token };
});
