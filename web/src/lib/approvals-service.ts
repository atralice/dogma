import 'server-only';
import { cache } from 'react';
import type { PullReview } from '@appmap/core';
import { appReader } from './db/github-reader';
import { appBotLogin, isAppMode } from './github-app';
import { loadOpenPulls } from './open-pulls-service';
import { buildPullApprovals, type PullApproval } from './pull-approvals';

/**
 * The open pull requests that need the stakeholder's approval, read live from GitHub as the App, once per request.
 * The base map of each pull request says who must approve, as in the merge gate. Null when GitHub cannot be read.
 */
export const loadPullApprovals = cache(async (owner: string, repo: string): Promise<PullApproval[] | null> => {
  if (!isAppMode()) return null;
  const fullName = `${owner}/${repo}`;
  try {
    const open = await loadOpenPulls(owner, repo);
    if (!open) return null;
    const reader = appReader();
    const [bot, reviewLists] = await Promise.all([appBotLogin(), Promise.all(open.map((p) => reader.pullReviews(fullName, p.number)))]);
    // The REST reviews carry body and commit_id too; ReviewInfo names only what the sync stores.
    const reviews = Object.fromEntries(open.map((p, i) => [p.number, reviewLists[i] as unknown as PullReview[]]));
    const byBase = new Map<string, ReturnType<typeof buildPullApprovals>>();
    for (const ref of new Set(open.map((p) => p.baseRef))) {
      const pulls = open.filter((p) => p.baseRef === ref);
      byBase.set(ref, (async () => buildPullApprovals(fullName, await reader.mapAt(fullName, ref), pulls, reviews, bot, (p, sha) => reader.compareFiles!(fullName, sha, p.headSha)))());
    }
    return (await Promise.all(byBase.values())).flat().sort((a, b) => a.pr - b.pr);
  } catch (error) {
    console.warn(`Approvals of ${fullName}: ${(error as Error).message}`);
    return null;
  }
});
