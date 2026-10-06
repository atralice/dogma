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

/** True when the stakeholder decides this decision: global ones, explicit ones, and those in a part she decides. */
function stakeholderDecides(base: AppMap, d: Decision): boolean {
  const { stakeholder } = base.control;
  if (!stakeholder) return false;
  if (d.assignee) return d.assignee === stakeholder;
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

/** The decisions that the branch adds or changes (D-21) and that the stakeholder decides. */
export function stakeholderDecisions(base: AppMap, head: AppMap): Decision[] {
  const before = new Map(base.decisions.map(({ data }) => [data.uid, JSON.stringify(data)]));
  return head.decisions.map(({ data }) => data).filter(d => before.get(d.uid) !== JSON.stringify(d) && stakeholderDecides(base, d));
}

export type ApprovalState = 'not-needed' | 'missing' | 'rejected' | 'stale' | 'approved';

export interface ApprovalStatus {
  state: ApprovalState;
  /** Person id of the stakeholder in the base map. */
  stakeholder?: string;
  /** Her parts that the pull request changes, as map ids. */
  subjects: string[];
  /** Her decisions on the branch. */
  decisions: Decision[];
  /** Her latest verdict. */
  latest?: Approval;
  /** For `stale`: her parts that the commits after her approval change. Empty when those commits cannot be read. */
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
  /** The paths changed from `sha` to the head; null when they cannot be read (for example after a force push). */
  changedFrom?: (sha: string) => Promise<readonly string[] | null>;
}

/** Does the pull request need the stakeholder, and has she approved it at this head? */
export async function approvalStatus(input: ApprovalInput): Promise<ApprovalStatus> {
  const { base, head, files, headSha } = input;
  const stakeholder = base.control.stakeholder;
  const subjects = stakeholderSubjects(base, files);
  const decisions = stakeholderDecisions(base, head);
  const status = { stakeholder, subjects, decisions };
  if (!stakeholder || (subjects.length === 0 && decisions.length === 0)) return { ...status, state: 'not-needed' };

  const latest = parseApprovals(base, input.reviews, input.appLogin).at(-1);
  if (!latest) return { ...status, state: 'missing' };
  if (latest.verdict === 'rejected') return { ...status, latest, state: 'rejected' };
  if (latest.sha === headSha) return { ...status, latest, state: 'approved' };
  const later = input.changedFrom ? await input.changedFrom(latest.sha) : null;
  if (later === null) return { ...status, latest, state: 'stale', changedSince: [] };
  const changedSince = stakeholderSubjects(base, later);
  return changedSince.length ? { ...status, latest, state: 'stale', changedSince } : { ...status, latest, state: 'approved' };
}

/** "Sign In, Core library" */
export function subjectTitles(map: AppMap, subjects: readonly string[]): string {
  return subjects.map(s => subjectTitle(map, s)).join(', ');
}

/** The `map gate` lines for the approval: none when it is not needed or it is in. */
export function approvalLines(base: AppMap, s: ApprovalStatus): string[] {
  const name = personName(base, s.stakeholder);
  const what = [
    s.subjects.length ? `changes ${subjectTitles(base, s.subjects)}` : '',
    s.decisions.length ? `has ${s.decisions.map(d => d.id).join(', ')}` : '',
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
      return [`${name} rejected this pull request on ${s.latest!.at}: ${s.latest!.why ?? 'no reason given'}. The agent changes the code from the reason, then ${name} approves ${where}.`];
    case 'stale':
      return [
        s.changedSince?.length
          ? `Commits after ${name} approved (at ${s.latest!.sha.slice(0, 7)}) change ${subjectTitles(base, s.changedSince)}. ${name} approves again ${where}.`
          : `${name} approved commit ${s.latest!.sha.slice(0, 7)}, which is not in this pull request any more. ${name} approves again ${where}.`,
      ];
  }
}
