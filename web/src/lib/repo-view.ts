import 'server-only';
import { cache } from 'react';
import { requireUser } from './auth';
import { requireAllowedUser } from './allowlist';
import { isAppMode, isRepoInInstallation, createAppInstallationToken } from './github-app';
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
export const loadRepoView = cache(async (owner: string, repo: string): Promise<LoadedMap> => {
  // 1. Session and allowlist check
  const { token } = await requireUser();
  requireAllowedUser(token?.login);
  
  // 2. Get a token that can read owner/repo
  let repoToken: string;
  if (isAppMode()) {
    // App mode: check installation and create an installation token
    if (!(await isRepoInInstallation(owner, repo))) {
      throw new Error(`Repository ${owner}/${repo} is not in the GitHub App installation`);
    }
    repoToken = await createAppInstallationToken(owner, repo);
  } else {
    // OAuth mode: use the user's token
    if (!token?.accessToken) {
      throw new Error('No access token available');
    }
    repoToken = token.accessToken;
  }
  
  // 3. Load the map from GitHub
  return loadMapFromGitHub(owner, repo, repoToken);
});
