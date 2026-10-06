import { approvalStatus, personName, subjectTitle, PROOF_START, PROOF_END, type AppMap, type Approval, type ApprovalState, type PullReview } from '@appmap/core';
import { extractSummary } from './dashboard';
import type { OpenPull } from './open-pulls';

// The stakeholder's approvals (spec 6b, 7 job 6; D-92-1, D-92-2). For each open pull request: does it need her, and
// where is her approval? The same rule as the merge gate (`approvalStatus` in core), read live from GitHub. She sees only
// the decision part: the plain summary, her parts by name, her decisions and the preview. No code, no diffs, no paths.

export interface PullApproval {
  pr: number;
  url: string;
  title?: string;
  branch: string;
  /** The branch it merges into: its map says who approves. */
  baseRef: string;
  headSha: string;
  /** The plain summary from the description; null when it has none. */
  summary: string | null;
  /** The preview link from the proof, when there is one. */
  preview?: string;
  /** Person id of the stakeholder in the base map. */
  stakeholder: string;
  stakeholderName: string;
  /** Her parts that the pull request changes, by plain name. */
  parts: string[];
  /** Her decisions that the branch adds or changes. */
  decisions: Array<{ id: string; title: string }>;
  /** Her decisions that the branch removes. */
  removed: Array<{ id: string; title: string }>;
  /** The branch changes who the stakeholder is, or her always-ask items. */
  controlChanged: boolean;
  state: Exclude<ApprovalState, 'not-needed' | 'approved'>;
  latest?: Approval;
  /** For `stale`: why she looks again (see `ApprovalStatus.staleReason`). */
  staleReason?: 'changed' | 'gone' | 'rejected';
  /** For `stale`: her parts that changed after she approved, by plain name. */
  changedSince: string[];
}

/** The first link on the Preview line of the proof bundle. */
export function proofPreview(body: string | null | undefined): string | undefined {
  if (!body) return undefined;
  const start = body.indexOf(PROOF_START);
  const end = body.indexOf(PROOF_END, start);
  const proof = start === -1 ? '' : body.slice(start, end === -1 ? undefined : end);
  return proof.match(/\*\*Preview:\*\*[^\n]*?(https:\/\/[^\s)>\]]+)/)?.[1]?.replace(/[.,:;]+$/, '');
}

/** The open pull requests that wait on her approval (missing, stale) or on the agent (rejected). Drafts are not ready for her. */
export async function buildPullApprovals(
  fullName: string,
  base: AppMap,
  open: readonly OpenPull[],
  reviews: Readonly<Record<number, readonly PullReview[]>>,
  appLogin: string | undefined,
  compare?: (pr: OpenPull, sha: string) => Promise<readonly string[] | null>,
): Promise<PullApproval[]> {
  const out: PullApproval[] = [];
  for (const p of open) {
    if (p.draft) continue;
    const s = await approvalStatus({
      base,
      head: p.map,
      files: p.files,
      headSha: p.headSha,
      reviews: reviews[p.number] ?? [],
      appLogin,
      changedFrom: compare && ((sha) => compare(p, sha)),
    });
    if (s.state === 'not-needed' || s.state === 'approved' || !s.stakeholder) continue;
    out.push({
      pr: p.number,
      url: `https://github.com/${fullName}/pull/${p.number}`,
      title: p.title,
      branch: p.branch,
      baseRef: p.baseRef,
      headSha: p.headSha,
      summary: extractSummary(p.body),
      preview: proofPreview(p.body),
      stakeholder: s.stakeholder,
      stakeholderName: personName(base, s.stakeholder),
      parts: s.subjects.map((x) => subjectTitle(base, x)),
      decisions: s.decisions.map((d) => ({ id: d.id, title: d.title })),
      removed: s.removed.map((d) => ({ id: d.id, title: d.title })),
      controlChanged: s.controlChanged,
      staleReason: s.staleReason,
      state: s.state,
      latest: s.latest,
      changedSince: (s.changedSince ?? []).map((x) => subjectTitle(base, x)),
    });
  }
  return out;
}

/** The prompt for the developer's agent after a rejection: change the code from her reason, in her words. */
export function rejectionPrompt(repo: string, a: PullApproval): string {
  return [
    `${a.stakeholderName} rejected the decision part of pull request #${a.pr} in ${repo} (branch ${a.branch}) in AppMap. AppMap posted it on the pull request as a review.`,
    `Her reason, in her words: ${JSON.stringify(a.latest?.why ?? '')}`,
    '',
    `1. Check out the branch ${a.branch} and pull it.`,
    `2. Change the code so it does what her reason asks. Do not change her words, and do not add a reason that she did not give. If a decision in .map/decisions/ records the call, propose another option there (keep \`proposed\`, with a new value and why).`,
    '3. Run `map validate` and fix every error.',
    `4. Commit and push. In the pull request description, say what you changed for her reason. Do not merge: ${a.stakeholderName} looks again in AppMap.`,
  ].join('\n');
}
