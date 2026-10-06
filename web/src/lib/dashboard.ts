import { SUMMARY_END, SUMMARY_START, subjectTitle, type AppMap } from '@appmap/core';
import type { ChangeRef } from './db/sync';
import type { BranchDecisions } from './branch-inbox';
import type { DecisionView } from './glance';
import type { WaitingItem } from './waiting';
import { rejectionPrompt, type PullApproval } from './pull-approvals';

// The developer dashboard (spec 5h, 6c): Needs you and What changed, in the app only (no email, no Slack). Text comes
// from GitHub when the page shows it: each pull request's plain summary from its description, written by the agent that
// did the work (#76). Nothing is generated when the page opens.

/** The plain summary between the AppMap markers of a pull request description, without its heading. */
export function extractSummary(body: string | null | undefined): string | null {
  if (!body) return null;
  // The markers count only on a line of their own: a description can name them in its text.
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === SUMMARY_START);
  const end = lines.findIndex((l, i) => i > start && l.trim() === SUMMARY_END);
  if (start === -1 || end === -1) return null;
  const text = lines.slice(start + 1, end).join('\n').replace(/^\s*#{1,6}\s*plain summary\s*$/im, '').trim();
  // The template's placeholder is not a summary.
  return text && !/^<[^>]*>$/s.test(text) ? text : null;
}

/** The text of one change, read from GitHub: a pull request's title and description, or a commit's message. */
export interface ChangeText {
  title: string;
  body?: string | null;
}

export interface ChangeItem {
  kind: 'pr' | 'commit';
  ref: string;
  url: string;
  title: string;
  at: string;
  author: string | null;
  proof: boolean;
  /** The plain summary from the pull request description; null when it has none. */
  summary: string | null;
  /** A commit outside the proof loop: its full message, marked "no proof attached, no summary". */
  message?: string;
}

export interface ChangeGroup {
  /** `feature:<id>`, or `other` for changes that touch no feature. */
  key: string;
  title: string;
  items: ChangeItem[];
}

export interface WhatChanged {
  /** The start of the list: the last visit, or a default window on the first visit. */
  since: string;
  /** True when `since` is the last visit, false when it is the default window. */
  lastVisit: boolean;
  groups: ChangeGroup[];
  count: number;
}

/** Changes since a time, grouped by the features they touched. A change in several features shows in each. */
export function buildWhatChanged(map: AppMap, changes: readonly ChangeRef[], texts: Readonly<Record<string, ChangeText>>, fullName: string, since: Date, lastVisit: boolean): WhatChanged {
  const groups = new Map<string, ChangeGroup>();
  for (const c of changes) {
    const text = texts[`${c.kind}:${c.ref}`];
    const item: ChangeItem = {
      kind: c.kind,
      ref: c.ref,
      url: `https://github.com/${fullName}/${c.kind === 'pr' ? 'pull' : 'commit'}/${c.ref}`,
      title: text?.title ?? (c.kind === 'pr' ? `Pull request #${c.ref}` : `Commit ${c.ref.slice(0, 7)}`),
      at: c.at,
      author: c.author,
      proof: c.proof,
      summary: c.kind === 'pr' ? extractSummary(text?.body) : null,
      ...(c.kind === 'commit' && text?.body ? { message: text.body } : {}),
    };
    const features = c.subjects.filter((s) => s.startsWith('feature:') && map.features.some((f) => `feature:${f.data.id}` === s));
    for (const key of features.length ? features : ['other']) {
      if (!groups.has(key)) groups.set(key, { key, title: key === 'other' ? 'Other changes' : subjectTitle(map, key), items: [] });
      groups.get(key)!.items.push(item);
    }
  }
  const list = [...groups.values()].sort((a, b) => Number(a.key === 'other') - Number(b.key === 'other') || a.title.localeCompare(b.title));
  return { since: since.toISOString(), lastVisit, groups: list, count: changes.length };
}

/** What waits on this person, at the top of the dashboard, with a count. Each decision is a decision card. */
export interface NeedsYou {
  count: number;
  /** Decisions on open branches that this person answers, grouped by pull request. */
  branches: BranchDecisions[];
  /** Open decisions on the default branch that this person answers. */
  main: DecisionView[];
  /** Pull requests that wait for this person's review (the developer only). */
  reviews: WaitingItem[];
  /** Pull requests that change a part this person decides as the stakeholder, and wait for her approval in AppMap. */
  approvals: PullApproval[];
  /** For the developer: answers given in AppMap that wait to go to the agent ("Agos answered D-43-1, send to your agent"). */
  handoffs: Handoff[];
}

export interface Handoff {
  kind: 'answers' | 'rejection';
  pr: number;
  url: string;
  branch: string;
  /** "Antonio Tralice answered D-80-1" */
  lines: string[];
  prompt: string;
}

export function buildNeedsYou(
  personId: string | undefined,
  inbox: readonly BranchDecisions[] | null,
  main: readonly DecisionView[],
  reviews: readonly WaitingItem[],
  developerId?: string,
  approvals: readonly PullApproval[] = [],
): NeedsYou {
  const mine = (d: DecisionView) => !!personId && d.assignee?.id === personId;
  // An answer that AppMap posted no longer waits on the person: it waits on the agent.
  const branches = (inbox ?? []).map((g) => ({ ...g, decisions: g.decisions.filter((d) => mine(d) && !d.posted) })).filter((g) => g.decisions.length > 0);
  // On a branch view, `main` is that branch's map: its pending decisions are already in the inbox.
  const inInbox = new Set((inbox ?? []).flatMap((g) => g.decisions.map((d) => d.uid)));
  const onMain = main.filter((d) => d.state !== 'answered' && mine(d) && !inInbox.has(d.uid));
  const prs = reviews.filter((r) => r.kind === 'review');
  const handoffs: Handoff[] =
    personId && personId === developerId
      ? (inbox ?? []).flatMap((g) =>
          g.afterReview
            ? [{ kind: 'answers' as const, pr: g.pr, url: g.url, branch: g.branch, prompt: g.afterReview, lines: g.decisions.flatMap((d) => (d.posted ? [`${d.posted.name} answered ${d.id}`] : [])) }]
            : [],
        )
      : [];
  // A rejection waits on the developer's agent: it changes the code from her reason.
  if (personId && personId === developerId) {
    for (const a of approvals.filter((x) => x.state === 'rejected')) {
      const repo = a.url.split('/').slice(3, 5).join('/');
      handoffs.push({ kind: 'rejection', pr: a.pr, url: a.url, branch: a.branch, prompt: rejectionPrompt(repo, a), lines: [`${a.stakeholderName} rejected the decision part: "${a.latest?.why ?? ''}"`] });
    }
  }
  // One person in both roles: their own review on GitHub is the approval, so the card is not needed (docs/design/STAKEHOLDER_APPROVAL.md).
  const mineToApprove = approvals.filter((a) => !!personId && personId !== developerId && a.stakeholder === personId && (a.state === 'missing' || a.state === 'stale'));
  return {
    count: branches.reduce((n, g) => n + g.decisions.length, 0) + onMain.length + prs.length + handoffs.length + mineToApprove.length,
    branches,
    main: onMain,
    reviews: prs,
    approvals: mineToApprove,
    handoffs,
  };
}

/** One GraphQL query for the text of each change: titles and descriptions of pull requests, messages of commits. */
export function changeTextQuery(changes: readonly ChangeRef[]): string {
  const fields = changes.map((c, i) =>
    c.kind === 'pr' ? `c${i}: pullRequest(number: ${Number(c.ref)}) { title body }` : `c${i}: object(oid: "${c.ref.replace(/[^0-9a-f]/gi, '')}") { ... on Commit { messageHeadline message } }`,
  );
  return `query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { ${fields.join(' ')} } }`;
}

/** The answer of `changeTextQuery`, keyed by `kind:ref`. */
export function parseChangeTexts(changes: readonly ChangeRef[], repository: Record<string, any>): Record<string, ChangeText> {
  const out: Record<string, ChangeText> = {};
  changes.forEach((c, i) => {
    const node = repository?.[`c${i}`];
    if (!node) return;
    out[`${c.kind}:${c.ref}`] = c.kind === 'pr' ? { title: node.title, body: node.body } : { title: node.messageHeadline, body: node.message };
  });
  return out;
}
