import 'server-only';
import type { AppMap } from '@appmap/core';
import type { BranchView } from './branch-view';
import { buildBranchInbox, type BranchDecisions } from './branch-inbox';
import { tryDb } from './db/client';
import { repoId } from './db/db';
import { inboxItems } from './db/inbox';
import { loadMapAt } from './map-service';
import { githubAll, repoPath } from './github';
import { appBotLogin, isAppMode } from './github-app';
import { requirePullsToken } from './tickets';
import { parseAnswers, type AppAnswer } from './answers';

/**
 * The decisions inbox across open branches, with each decision read from GitHub at its branch head when the page shows
 * it. Null when there is no database, or it does not answer.
 */
export async function loadBranchInbox(owner: string, repo: string, token: string, branchView?: BranchView): Promise<BranchDecisions[] | null> {
  const db = await tryDb();
  if (!db) return null;
  try {
    const items = await inboxItems(db, await repoId(db, `${owner}/${repo}`));
    const maps = new Map<string, AppMap>();
    await Promise.all(
      [...new Map(items.map((i) => [i.headSha, i.branch]))].map(async ([sha, branch]) => {
        maps.set(sha, (await loadMapAt(owner, repo, token, branch, sha)).map);
      }),
    );
    const titles = Object.fromEntries((branchView?.branches ?? []).flatMap((b) => (b.pr ? [[b.pr.number, b.pr.title]] : [])));
    const answers = await postedAnswers(owner, repo, [...new Set(items.map((i) => i.pr))]);
    return buildBranchInbox(`${owner}/${repo}`, items, (sha) => maps.get(sha), titles, answers);
  } catch (error) {
    console.warn(`Decisions inbox of ${owner}/${repo}: ${(error as Error).message}`);
    return null;
  }
}

/**
 * The answers AppMap posted on each pull request, read from its reviews on GitHub (the record of each answer). Only
 * the App's own reviews count. None when the reviews cannot be read.
 */
async function postedAnswers(owner: string, repo: string, prs: readonly number[]): Promise<Record<number, AppAnswer[]>> {
  if (!prs.length || !isAppMode()) return {};
  try {
    const [token, bot] = await Promise.all([requirePullsToken(owner, repo), appBotLogin()]);
    const lists = await Promise.all(prs.map((n) => githubAll<any>(`${repoPath(owner, repo)}/pulls/${n}/reviews`, token, 'Failed to read reviews')));
    return Object.fromEntries(prs.map((n, i) => [n, parseAnswers(lists[i], bot)]));
  } catch (error) {
    console.warn(`Answers on the pull requests of ${owner}/${repo}: ${(error as Error).message}`);
    return {};
  }
}
