import 'server-only';
import { buildBranchInbox, type BranchDecisions } from './branch-inbox';
import { githubAll, repoPath } from './github';
import { appBotLogin, isAppMode } from './github-app';
import { requirePullsToken } from './tickets';
import { parseAnswers, type AppAnswer } from './answers';
import { inboxOf } from './open-pulls';
import { loadOpenPulls } from './open-pulls-service';

/**
 * The decisions inbox across open branches, read live from the open pull requests, with each decision read at its
 * branch head. Null when the open pull requests cannot be read.
 */
export async function loadBranchInbox(owner: string, repo: string): Promise<BranchDecisions[] | null> {
  const open = await loadOpenPulls(owner, repo);
  if (!open) return null;
  try {
    const items = inboxOf(open);
    const maps = new Map(open.map((p) => [p.headSha, p.map]));
    const titles = Object.fromEntries(open.flatMap((p) => (p.title ? [[p.number, p.title]] : [])));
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
