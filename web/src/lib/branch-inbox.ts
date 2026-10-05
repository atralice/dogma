import type { AppMap } from '@appmap/core';
import { reduceMapDecisions } from '@appmap/core';
import { decisionView, type DecisionView } from './glance';
import type { InboxItem } from './db/inbox';

/** The decisions inbox, one group for each open pull request: its pending decisions as decision cards. */
export interface BranchDecisions {
  pr: number;
  branch: string;
  /** From GitHub when the page shows it; absent when it could not be read. */
  title?: string;
  url: string;
  /** Oldest first. */
  decisions: Array<DecisionView & { since: string }>;
}

/**
 * Groups inbox items by pull request, oldest waiting first, with each decision read from the map at the branch head.
 * An item whose decision is not in that map (the branch moved on since the index ran) is left out.
 */
export function buildBranchInbox(
  fullName: string,
  items: readonly InboxItem[],
  mapAt: (sha: string) => AppMap | undefined,
  titles: Readonly<Record<number, string>> = {},
): BranchDecisions[] {
  const groups = new Map<number, BranchDecisions>();
  for (const item of items) {
    const map = mapAt(item.headSha);
    const d = map && reduceMapDecisions(map).byUid.get(item.uid);
    if (!map || !d) continue;
    if (!groups.has(item.pr)) {
      groups.set(item.pr, { pr: item.pr, branch: item.branch, title: titles[item.pr], url: `https://github.com/${fullName}/pull/${item.pr}`, decisions: [] });
    }
    groups.get(item.pr)!.decisions.push({ ...decisionView(map, d), since: item.since });
  }
  return [...groups.values()];
}
