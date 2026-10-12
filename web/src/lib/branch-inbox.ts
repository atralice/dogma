import type { AppMap } from '@appmap/core';
import { answerLabel, personName, promptsOf, reduceMapDecisions } from '@appmap/core';
import { decisionView, type DecisionView } from './glance';
import { afterReviewPrompt, type AppAnswer } from './answers';
import type { InboxItem } from './db/inbox';

/** An answer given in AppMap and posted on the pull request, that the agent has not written into the file yet. */
export interface PostedAnswer {
  name: string;
  at: string;
  /** The option picked, as its label. */
  label?: string;
  why?: string;
  refused?: { label: string; why: string };
}

export type BranchDecision = DecisionView & { since: string; posted?: PostedAnswer };

/** The decisions inbox, one group for each open pull request: its pending decisions as decision cards. */
export interface BranchDecisions {
  pr: number;
  branch: string;
  /** From GitHub when the page shows it; absent when it could not be read. */
  title?: string;
  url: string;
  /** Oldest first. */
  decisions: BranchDecision[];
  /** The after-review prompt, when some answers wait for the agent to write them. */
  afterReview?: string;
}

/**
 * Groups inbox items by pull request, oldest waiting first, with each decision read from the map at the branch head.
 * An item whose decision is not in that map (the branch moved on since the index ran) is left out. `answers` are the
 * answers that AppMap posted on each pull request.
 */
export function buildBranchInbox(
  fullName: string,
  items: readonly InboxItem[],
  mapAt: (sha: string) => AppMap | undefined,
  titles: Readonly<Record<number, string>> = {},
  answers: Readonly<Record<number, readonly AppAnswer[]>> = {},
): BranchDecisions[] {
  const groups = new Map<number, BranchDecisions>();
  // The after-review template comes from the map at the branch head: the repo's own file, or AppMap's default.
  const templates = new Map<number, string>();
  for (const item of items) {
    const map = mapAt(item.headSha);
    const d = map && reduceMapDecisions(map).byUid.get(item.uid);
    if (!map || !d) continue;
    templates.set(item.pr, promptsOf(map)['after-review']);
    if (!groups.has(item.pr)) {
      groups.set(item.pr, { pr: item.pr, branch: item.branch, title: titles[item.pr], url: `https://github.com/${fullName}/pull/${item.pr}`, decisions: [] });
    }
    const a = answers[item.pr]?.find((x) => x.uid === d.uid);
    const posted: PostedAnswer | undefined = a && {
      name: personName(map, a.by),
      at: a.at,
      ...(a.value !== undefined && { label: answerLabel(d, a.value) }),
      ...(a.why && { why: a.why }),
      ...(a.refused && { refused: { label: answerLabel(d, a.refused.value), why: a.refused.why } }),
    };
    groups.get(item.pr)!.decisions.push({ ...decisionView(map, d), since: item.since, ...(posted && { posted }) });
  }
  for (const g of groups.values()) {
    const pending = (answers[g.pr] ?? []).filter((a) => g.decisions.some((d) => d.uid === a.uid));
    if (pending.length) g.afterReview = afterReviewPrompt(templates.get(g.pr)!, fullName, g.pr, g.branch, pending);
  }
  return [...groups.values()];
}
