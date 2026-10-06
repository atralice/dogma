import { assigneeFor, reduceMapDecisions, type AppMap } from '@appmap/core';
import type { GitHubPull } from './pulls';

// One decisions inbox across every open branch (spec 5g). The pending decisions of a branch are those that it adds or
// changes and that have no answer (D-21). Nobody opens a branch to find them. AppMap reads them live from the open pull
// requests (open-pulls.ts), so an item resolves as soon as the decision gets an answer on the branch, or the pull request
// merges or closes. The branch view still shows each branch's own map.

/** The decisions that `files` (the paths a pull request changes) add or change, with no answer, at the head of a chain. */
export function pendingDecisions(map: AppMap, files: readonly string[]) {
  const changed = new Set(files);
  const log = reduceMapDecisions(map);
  return map.decisions
    .filter(({ file, data: d }) => changed.has(`.map/${file}`) && !d.answer && !log.supersededBy.has(d.uid))
    .map(({ data: d }) => d);
}

export interface InboxItem {
  pr: number;
  uid: string;
  decisionId: string;
  branch: string;
  headSha: string;
  assignee: string | null;
  /** Since when it waits: its proposal date, else when its pull request opened. */
  since: string;
}

/** The inbox items of one open pull request. */
export function inboxItemsOf(map: AppMap, files: readonly string[], p: GitHubPull): InboxItem[] {
  return pendingDecisions(map, files).map((d) => ({
    pr: p.number,
    uid: d.uid,
    decisionId: d.id,
    branch: p.head.ref,
    headSha: p.head.sha,
    assignee: assigneeFor(map, d) ?? null,
    since: d.proposed?.at && /^\d{4}-\d{2}-\d{2}/.test(String(d.proposed.at)) ? `${String(d.proposed.at).slice(0, 10)}T00:00:00.000Z` : new Date(p.created_at).toISOString(),
  }));
}
