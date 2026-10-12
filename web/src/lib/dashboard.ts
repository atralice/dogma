import { SUMMARY_END, SUMMARY_START, personByGithub, personName, subjectTitle, type AppMap } from '@appmap/core';
import type { ChangeRef } from './db/sync';
import { groomedParts } from './ticket-context';
import { unaskedModules } from './unasked';
import type { BranchDecisions } from './branch-inbox';
import type { DecisionView } from './glance';
import type { WaitingItem } from './waiting';
import type { ControlRequest } from './control-requests';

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
  /** A pull request: when it opened, who merged it, and the uids of the decision files it changed (#134). */
  createdAt?: string;
  mergedBy?: string | null;
  decisions?: string[];
  /** The tickets in this repo that the pull request closes ("Closes #N"). */
  tickets?: Array<{ body: string }>;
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
  /** Who approved the pull request on GitHub: names from the map, else GitHub logins. */
  approvedBy: string[];
  /** The stakeholder answered decisions of this pull request (D-96-2): her name and her last answer (#134). */
  stakeholder?: { name: string; at: string };
  /** Who merged the pull request, when no one else approved it. */
  mergedBy?: string;
  /** Modules that the change touched and its tickets do not name (#141). Empty: none, or no ticket names a part. */
  unasked: string[];
  /** The parts that the change touched, by title. */
  parts: string[];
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

/**
 * The stakeholder approves by answering her decisions on the branch (D-96-2). Answers are never edited, so the map has
 * the answers of the decision files that the pull request changed. Only an answer given while the pull request was
 * open counts: not one given later in another pull request, nor an old one in a file that it only touched.
 */
function stakeholderAnswer(map: AppMap, uids: readonly string[], opened: string | undefined, merged: string): Pick<ChangeItem, 'stakeholder'> | undefined {
  const her = map.control.stakeholder;
  const from = opened?.slice(0, 10) ?? '';
  const to = merged.slice(0, 10);
  const at = map.decisions
    .flatMap(({ data: d }) => (her && uids.includes(d.uid) && d.answer?.by === her && String(d.answer.at) >= from && String(d.answer.at) <= to ? [String(d.answer.at)] : []))
    .sort()
    .pop();
  return at ? { stakeholder: { name: personName(map, her), at } } : undefined;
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
      approvedBy: (c.approvers ?? []).map((login) => personByGithub(map, login)?.name ?? login),
      ...(text?.mergedBy && { mergedBy: personByGithub(map, text.mergedBy)?.name ?? text.mergedBy }),
      ...(stakeholderAnswer(map, text?.decisions ?? [], text?.createdAt, c.at) ?? {}),
      unasked: unaskedModules(map, [...new Set((text?.tickets ?? []).flatMap((t) => groomedParts(map, t.body)))], c.subjects),
      parts: [],
    };
    const features = c.subjects.filter((s) => s.startsWith('feature:') && map.features.some((f) => `feature:${f.data.id}` === s));
    item.parts = features.map((f) => subjectTitle(map, f));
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
  /** For the developer: answers given in AppMap that wait to go to the agent ("Agos answered D-43-1, send to your agent"). */
  handoffs: Handoff[];
  /** For the developer: control changes that the stakeholder sent in AppMap, waiting to go to the agent (#95). */
  controlRequests: ControlRequest[];
}

export interface Handoff {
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
  controlRequests: readonly ControlRequest[] = [],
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
            ? [{ pr: g.pr, url: g.url, branch: g.branch, prompt: g.afterReview, lines: g.decisions.flatMap((d) => (d.posted ? [`${d.posted.name} answered ${d.id}`] : [])) }]
            : [],
        )
      : [];
  const control = personId && personId === developerId ? [...controlRequests] : [];
  return {
    count: branches.reduce((n, g) => n + g.decisions.length, 0) + onMain.length + prs.length + handoffs.length + control.length,
    branches,
    main: onMain,
    reviews: prs,
    handoffs,
    controlRequests: control,
  };
}

/** One GraphQL query for the text of each change: titles and descriptions of pull requests, messages of commits. */
export function changeTextQuery(changes: readonly ChangeRef[]): string {
  const fields = changes.map((c, i) =>
    c.kind === 'pr' ? `c${i}: pullRequest(number: ${Number(c.ref)}) { title body createdAt mergedBy { login } files(first: 100) { nodes { path } } closingIssuesReferences(first: 10) { nodes { body repository { nameWithOwner } } } }` : `c${i}: object(oid: "${c.ref.replace(/[^0-9a-f]/gi, '')}") { ... on Commit { messageHeadline message } }`,
  );
  return `query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { ${fields.join(' ')} } }`;
}

/** The answer of `changeTextQuery`, keyed by `kind:ref`. */
export function parseChangeTexts(changes: readonly ChangeRef[], repository: Record<string, any>, fullName = ''): Record<string, ChangeText> {
  const out: Record<string, ChangeText> = {};
  changes.forEach((c, i) => {
    const node = repository?.[`c${i}`];
    if (!node) return;
    out[`${c.kind}:${c.ref}`] =
      c.kind === 'pr'
        ? {
            title: node.title,
            body: node.body,
            createdAt: node.createdAt,
            // A ticket in another repo names parts of another map: it is left out.
            tickets: (node.closingIssuesReferences?.nodes ?? [])
              .filter((t: { repository?: { nameWithOwner?: string } }) => t.repository?.nameWithOwner?.toLowerCase() === fullName.toLowerCase())
              .map((t: { body: string | null }) => ({ body: t.body ?? '' })),
            mergedBy: node.mergedBy?.login ?? null,
            // GitHub gives at most 100 files in one page: a decision file after them is not seen.
            decisions: (node.files?.nodes ?? []).flatMap((f: { path: string }) => f.path.match(/^\.map\/decisions\/([0-9a-f-]{36})\.ya?ml$/)?.[1] ?? []),
          }
        : { title: node.messageHeadline, body: node.message };
  });
  return out;
}

/**
 * Needs you for the stakeholder's overseer view (spec 7): only her decisions. Pull request reviews and hand-offs to an
 * agent (answers and control changes) are the developer's work, and they show code, so the view leaves them out.
 */
export function stakeholderNeedsYou(n: NeedsYou): NeedsYou {
  return { ...n, reviews: [], handoffs: [], controlRequests: [], count: n.count - n.reviews.length - n.handoffs.length - n.controlRequests.length };
}
