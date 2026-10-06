import type { AppMap, Decision } from './types.js';
import { checkFiles, controlFor, personByGithub, personName } from './control.js';
import { subjectTitle } from './flows.js';

// The stakeholder's approval of a pull request (spec 6b, 7; docs/design/STAKEHOLDER_APPROVAL.md). She approves or
// rejects the decision part in AppMap. The AppMap GitHub App posts it as a review with a marker, so GitHub holds the
// record. The merge gate reads it back (D-92-1). The base map says who must approve: a pull request cannot change that
// for itself. Her approval holds until a later commit changes one of her parts (D-92-2).

export interface Approval {
  /** Person id of the stakeholder. */
  by: string;
  /** YYYY-MM-DD */
  at: string;
  /** The head commit that she saw. */
  sha: string;
  verdict: 'approved' | 'rejected';
  /** Her reason, in her words. A rejection always has one. */
  why?: string;
}

/** A pull request review, as the GitHub REST API gives it. */
export interface PullReview {
  body?: string | null;
  user?: { login?: string; type?: string } | null;
  state?: string;
  commit_id?: string | null;
  submitted_at?: string | null;
}

const MARKER = /<!-- appmap:approval v1 (\{.*?\}) -->/gs;

/** The review text: a line for people, and the approval as data for the gate and for AppMap to read back. */
export function approvalComment(a: Approval, name: string, parts: readonly string[]): string {
  const lines = [`**${name} ${a.verdict} the decision part of this pull request** in AppMap.`];
  if (parts.length) lines.push(`Parts: ${parts.join(', ')}`);
  if (a.why) lines.push(`${a.verdict === 'rejected' ? 'Reason' : 'Why'}: ${a.why}`);
  if (a.verdict === 'rejected') lines.push('', 'The pull request cannot merge. The agent changes the code from this reason, then she looks again.');
  // `-->` in a reason must not end the comment early.
  lines.push(`<!-- appmap:approval v1 ${JSON.stringify(a).replace(/--/g, '-\\u002d')} -->`);
  return lines.join('\n');
}

const sameLogin = (a: string | undefined, b: string | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * Her verdicts on a pull request, oldest first. Only reviews by AppMap's own GitHub App count (`appLogin`): anyone who
 * can comment could write the marker. When the stakeholder is also the developer (one person in both roles), her own
 * submitted GitHub review counts too: a request for changes is a rejection, any other review an approval.
 */
export function parseApprovals(base: AppMap, reviews: readonly PullReview[], appLogin: string | undefined): Approval[] {
  const stakeholder = base.control.stakeholder;
  if (!stakeholder) return [];
  const onePerson = stakeholder === base.control.developer;
  const out: Approval[] = [];
  const ordered = [...reviews].sort((a, b) => (a.submitted_at ?? '').localeCompare(b.submitted_at ?? ''));
  for (const r of ordered) {
    if (r.user?.type === 'Bot' && sameLogin(r.user.login, appLogin)) {
      for (const m of (r.body ?? '').matchAll(MARKER)) {
        try {
          const a = JSON.parse(m[1]) as Approval;
          const valid = a.by === stakeholder && typeof a.sha === 'string' && typeof a.at === 'string' && (a.verdict === 'approved' || a.verdict === 'rejected');
          if (valid) out.push(a);
        } catch {}
      }
    } else if (onePerson && r.commit_id && personByGithub(base, r.user?.login ?? undefined)?.id === stakeholder) {
      if (!['APPROVED', 'COMMENTED', 'CHANGES_REQUESTED'].includes(r.state ?? '')) continue;
      const rejected = r.state === 'CHANGES_REQUESTED';
      const why = r.body?.trim() || undefined;
      out.push({ by: stakeholder, at: (r.submitted_at ?? '').slice(0, 10), sha: r.commit_id, verdict: rejected ? 'rejected' : 'approved', ...(why && { why }) });
    }
  }
  return out;
}

/**
 * True when the stakeholder decides this decision in the base map: global ones, those assigned to her, and those in a
 * part she decides. An `assignee` counts only when the base map has it (`trustAssignee`): a branch cannot move a decision
 * in her part away from her by naming someone else.
 */
function stakeholderDecides(base: AppMap, d: Decision, trustAssignee: boolean): boolean {
  const { stakeholder } = base.control;
  if (!stakeholder) return false;
  if (d.assignee === stakeholder) return true;
  if (d.assignee && trustAssignee) return false;
  return d.scope === 'global' || controlFor(base, d.scope).decides === 'stakeholder';
}

/** The parts and zones in `files` that the stakeholder decides, as map ids (`zone:core`), read from the base map. */
export function stakeholderSubjects(base: AppMap, files: readonly string[]): string[] {
  const subjects = new Set<string>();
  for (const f of checkFiles(base, files).files) {
    for (const m of f.control.marks) if (m.decides === 'stakeholder') subjects.add(m.subject);
  }
  return [...subjects].sort();
}

/** The decisions that the branch adds or changes (D-21) and that the stakeholder decides, and hers that it removes. */
export function stakeholderDecisions(base: AppMap, head: AppMap): { changed: Decision[]; removed: Decision[] } {
  const before = new Map(base.decisions.map(({ data }) => [data.uid, data]));
  const after = new Set(head.decisions.map(({ data }) => data.uid));
  const changed = head.decisions
    .map(({ data }) => data)
    .filter(d => {
      const old = before.get(d.uid);
      if (old && JSON.stringify(old) === JSON.stringify(d)) return false;
      return stakeholderDecides(base, d, false) || (!!old && stakeholderDecides(base, old, true));
    });
  const removed = [...before.values()].filter(d => !after.has(d.uid) && stakeholderDecides(base, d, true));
  return { changed, removed };
}

const RANK: Record<string, number> = { developer: 0, stakeholder: 1, 'off-limits': 2 };

/**
 * What the branch takes away from her in control.yaml: her marks (stakeholder or off-limits) that the head map removes
 * or makes weaker, and a change of the stakeholder or of her always-ask items. A head map whose control does not load
 * reads as empty, so it takes away everything.
 */
export function weakenedControl(base: AppMap, head: AppMap): { subjects: string[]; settings: boolean } {
  const headRank = new Map<string, number>();
  for (const m of head.control.critical ?? []) headRank.set(m.subject, Math.max(headRank.get(m.subject) ?? 0, RANK[m.decides] ?? 0));
  const subjects = new Set((base.control.critical ?? []).filter(m => m.decides !== 'developer' && (headRank.get(m.subject) ?? 0) < (RANK[m.decides] ?? 0)).map(m => m.subject));
  const headAsk = new Set((head.control.always_ask ?? []).map(i => JSON.stringify(i)));
  const settings = head.control.stakeholder !== base.control.stakeholder || (base.control.always_ask ?? []).some(i => !headAsk.has(JSON.stringify(i)));
  return { subjects: [...subjects].sort(), settings };
}

const CONTROL_FILE = '.map/control.yaml';

export type ApprovalState = 'not-needed' | 'missing' | 'rejected' | 'stale' | 'approved';

export interface ApprovalStatus {
  state: ApprovalState;
  /** Person id of the stakeholder in the base map. */
  stakeholder?: string;
  /** Her parts that the pull request changes, as map ids. */
  subjects: string[];
  /** Her decisions that the branch adds or changes. */
  decisions: Decision[];
  /** Her decisions that the branch removes. */
  removed: Decision[];
  /** The branch changes who the stakeholder is, or removes or changes her always-ask items. */
  controlChanged: boolean;
  /** Her latest verdict. */
  latest?: Approval;
  /**
   * For `stale`, why she looks again: `changed` (commits after her approval change her parts, listed in `changedSince`,
   * or her control), `gone` (the commit she approved is not in the pull request any more, or the commits after it cannot
   * be read in full), or `rejected` (new commits after her rejection).
   */
  staleReason?: 'changed' | 'gone' | 'rejected';
  changedSince?: string[];
}

export interface ApprovalInput {
  /** The map of the base branch: it says who must approve. */
  base: AppMap;
  /** The map at the head of the pull request. */
  head: AppMap;
  /** The paths that the pull request changes. */
  files: readonly string[];
  headSha: string;
  reviews: readonly PullReview[];
  /** The login of the AppMap GitHub App, for example `appmap[bot]`. */
  appLogin?: string;
  /** The paths changed from `sha` to the head; null when they cannot be read in full (for example after a force push). */
  changedFrom?: (sha: string) => Promise<readonly string[] | null>;
}

/** Does the pull request need the stakeholder, and has she approved it at this head? */
export async function approvalStatus(input: ApprovalInput): Promise<ApprovalStatus> {
  const { base, head, files, headSha } = input;
  const stakeholder = base.control.stakeholder;
  // control.yaml is in the developer's map files, so a change there that takes control away from her counts as her part.
  const weakened = files.includes(CONTROL_FILE) ? weakenedControl(base, head) : { subjects: [], settings: false };
  const subjects = [...new Set([...stakeholderSubjects(base, files), ...weakened.subjects])].sort();
  const { changed: decisions, removed } = stakeholderDecisions(base, head);
  const status = { stakeholder, subjects, decisions, removed, controlChanged: weakened.settings };
  if (!stakeholder || (subjects.length === 0 && decisions.length === 0 && removed.length === 0 && !weakened.settings)) return { ...status, state: 'not-needed' };

  const latest = parseApprovals(base, input.reviews, input.appLogin).at(-1);
  if (!latest) return { ...status, state: 'missing' };
  if (latest.verdict === 'rejected') {
    // New commits after a rejection: the agent changed the code from her reason, so she looks again.
    return latest.sha === headSha ? { ...status, latest, state: 'rejected' } : { ...status, latest, state: 'stale', staleReason: 'rejected', changedSince: [] };
  }
  if (latest.sha === headSha) return { ...status, latest, state: 'approved' };
  const later = input.changedFrom ? await input.changedFrom(latest.sha) : null;
  if (later === null) return { ...status, latest, state: 'stale', staleReason: 'gone', changedSince: [] };
  const laterControl = later.includes(CONTROL_FILE) ? weakened : { subjects: [], settings: false };
  const changedSince = [...new Set([...stakeholderSubjects(base, later), ...laterControl.subjects])].sort();
  return changedSince.length || laterControl.settings
    ? { ...status, latest, state: 'stale', staleReason: 'changed', changedSince }
    : { ...status, latest, state: 'approved' };
}

/** "Sign In, Core library" */
export function subjectTitles(map: AppMap, subjects: readonly string[]): string {
  return subjects.map(s => subjectTitle(map, s)).join(', ');
}

/** Her reason as a sentence: a full stop only when it has no end mark. */
const reason = (why: string | undefined) => (why ? (/[.!?]$/.test(why.trim()) ? why.trim() : `${why.trim()}.`) : 'No reason given.');

/** The `map gate` lines for the approval: none when it is not needed or it is in. */
export function approvalLines(base: AppMap, s: ApprovalStatus): string[] {
  const name = personName(base, s.stakeholder);
  const what = [
    s.subjects.length ? `changes ${subjectTitles(base, s.subjects)}` : '',
    s.decisions.length ? `has ${s.decisions.map(d => d.id).join(', ')}` : '',
    s.removed.length ? `removes ${s.removed.map(d => d.id).join(', ')}` : '',
    s.controlChanged ? `changes who decides what` : '',
  ].filter(Boolean).join(' and ');
  // One person in both roles approves with their own review on GitHub (parseApprovals).
  const where = s.stakeholder && s.stakeholder === base.control.developer ? 'with a review of this pull request' : 'in AppMap';
  switch (s.state) {
    case 'not-needed':
    case 'approved':
      return [];
    case 'missing':
      return [`This pull request ${what}. ${name} approves the decision part ${where}.`];
    case 'rejected':
      return [`${name} rejected this pull request on ${s.latest!.at}: ${reason(s.latest!.why)} The agent changes the code from the reason, then ${name} approves ${where}.`];
    case 'stale': {
      const at = s.latest!.sha.slice(0, 7);
      if (s.staleReason === 'rejected') return [`${name} rejected commit ${at}: ${reason(s.latest!.why)} New commits are here. ${name} looks again and approves ${where}.`];
      if (s.staleReason === 'changed') {
        const changes = s.changedSince?.length ? subjectTitles(base, s.changedSince) : 'who decides what';
        return [`Commits after ${name} approved (at ${at}) change ${changes}. ${name} approves again ${where}.`];
      }
      return [`${name} approved commit ${at}, but the commits after it cannot be read in full, or it is not in this pull request any more. ${name} approves again ${where}.`];
    }
  }
}
