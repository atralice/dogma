// The live "waiting on you" strip (spec 5f): at the top of Mission Control, the finished work that waits for the
// developer's review or decision, and the age of the oldest item. From GitHub data only, so it works before the plugin.
// No @appmap/core imports: plain data in, plain data out, so the local preview can build it too.

/** An open pull request as GitHub gives it, with the latest review of each reviewer. */
export interface OpenPullState {
  number: number;
  title: string;
  url: string;
  draft: boolean;
  createdAt: string;
  /** When its head commit was made: when the work last changed. */
  lastCommitAt: string | null;
  reviews: Array<{ login: string; state: string; at: string | null }>;
}

/** A pending decision on an open branch (the decisions inbox), as ids and times. */
export interface WaitingDecision {
  pr: number;
  decisionId: string;
  assignee: string | null;
  since: string;
}

export interface WaitingItem {
  kind: 'review' | 'decision';
  /** `#110`, or `D-80-1` */
  ref: string;
  /** The pull request title for a review; the pull request for a decision. */
  label: string;
  url: string;
  since: string;
}

export interface WaitingStripView {
  items: WaitingItem[];
  /** The oldest item: since when it waits. */
  oldest?: string;
  /** Why some items could not be read, e.g. a missing GitHub App permission. */
  notes: string[];
  /** Agent sessions running now, from the plugin's usage events. Absent without them. */
  agentsRunning?: number;
}

/**
 * The developer reviews a pull request when it is not a draft and they have not approved it or asked for changes since
 * its last commit. A decision waits on the person who answers it.
 */
export function buildWaitingStrip(input: {
  fullName: string;
  pulls: readonly OpenPullState[] | null;
  decisions: readonly WaitingDecision[] | null;
  viewer: { personId?: string; login?: string };
  developer: { personId?: string; login?: string };
  notes?: string[];
  agentsRunning?: number | null;
}): WaitingStripView {
  const { fullName, viewer, developer } = input;
  const isDeveloper =
    (!!viewer.personId && viewer.personId === developer.personId) || (!!viewer.login && viewer.login.toLowerCase() === developer.login?.toLowerCase());
  const items: WaitingItem[] = [];
  if (isDeveloper) {
    const dev = developer.login?.toLowerCase() ?? viewer.login?.toLowerCase();
    for (const p of input.pulls ?? []) {
      if (p.draft) continue;
      const done = p.reviews.some(
        (r) => r.login.toLowerCase() === dev && (r.state === 'APPROVED' || r.state === 'CHANGES_REQUESTED') && (!p.lastCommitAt || (r.at ?? '') >= p.lastCommitAt),
      );
      if (!done) items.push({ kind: 'review', ref: `#${p.number}`, label: p.title, url: p.url, since: p.lastCommitAt ?? p.createdAt });
    }
  }
  for (const d of input.decisions ?? []) {
    if (!viewer.personId || d.assignee !== viewer.personId) continue;
    items.push({ kind: 'decision', ref: d.decisionId, label: `on #${d.pr}`, url: `https://github.com/${fullName}/pull/${d.pr}`, since: d.since });
  }
  items.sort((a, b) => a.since.localeCompare(b.since));
  return { items, oldest: items[0]?.since, notes: input.notes ?? [], ...(input.agentsRunning != null && { agentsRunning: input.agentsRunning }) };
}

/** "3 h", "2 d": how long since `iso`. */
export function age(iso: string, now: Date = new Date()): string {
  const hours = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} d`;
}
