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
 * Server actions (packFeature, getWhoOwns) keep their own checks.
 */
export const loadRepoView = cache(async (owner: string, repo: string): Promise<LoadedMap> => 
  loadMapFromGitHub(owner, repo, await requireRepoToken(owner, repo))
);
