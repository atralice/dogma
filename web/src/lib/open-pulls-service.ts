import 'server-only';
import { cache } from 'react';
import { appReader } from './db/github-reader';
import { isAppMode } from './github-app';
import { openPulls, type OpenPull } from './open-pulls';

/**
 * The open pull requests of a repo with their parts and pending decisions, read live as the GitHub App, once per
 * request. Null when the App is not set up or GitHub does not answer: the pages that need them say so.
 * Call it only after the page has checked that the signed-in login can read the repo.
 */
export const loadOpenPulls = cache(async (owner: string, repo: string): Promise<OpenPull[] | null> => {
  if (!isAppMode()) return null;
  try {
    return await openPulls(appReader(), `${owner}/${repo}`);
  } catch (error) {
    console.warn(`Open pull requests of ${owner}/${repo}: ${(error as Error).message}`);
    return null;
  }
});
