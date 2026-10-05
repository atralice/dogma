import { answerLabel, answerOptions, type AnswerValue, type Decision } from '@appmap/core';

// An answer given in AppMap (spec 6c, "How an answer reaches the branch"). AppMap posts it on the pull request as a
// review comment under its own identity, so GitHub holds the record at once. The developer then hands the after-review
// prompt to their agent, and the agent writes the answer into the decision file. The web app never writes to the repo,
// and the database is never the only copy of an answer: these comments are the record, and AppMap reads them back.

export interface AppAnswer {
  uid: string;
  /** D-80-1 */
  id: string;
  /** Person id of who answered. */
  by: string;
  /** YYYY-MM-DD */
  at: string;
  /** The option picked. Absent for a refusal alone. */
  value?: AnswerValue;
  /** Their reason, in their words. */
  why?: string;
  /** The suggested option they refused, with their reason. */
  refused?: { value: AnswerValue; why: string };
}

export interface AnswerInput {
  value?: AnswerValue;
  why?: string;
  /** Refuse the suggested option. Needs a reason. */
  refuse?: boolean;
}

const MAX_WHY = 1000;

/** The answer to record, or why it cannot be. Only an option of the question; a refusal needs a reason. */
export function checkAnswer(d: Decision, personId: string, input: AnswerInput, today: string): AppAnswer | { error: string } {
  if (d.answer) return { error: `${d.id} already has an answer on the branch.` };
  const why = input.why?.trim() || undefined;
  if (why && why.length > MAX_WHY) return { error: `Keep the reason under ${MAX_WHY} characters.` };
  const option = input.value === undefined || input.value === '' ? undefined : answerOptions(d).find((o) => String(o.value) === String(input.value));
  if (input.value !== undefined && input.value !== '' && !option) return { error: `"${input.value}" is not an option of ${d.id}.` };
  let refused: AppAnswer['refused'];
  if (input.refuse) {
    if (!d.proposed) return { error: `${d.id} has no suggested option to refuse.` };
    if (!why) return { error: 'Say why you refuse the suggested option. The agent changes the code from your reason.' };
    if (option && String(option.value) === String(d.proposed.value)) return { error: 'You cannot refuse and pick the same option.' };
    refused = { value: d.proposed.value, why };
  }
  if (!option && !refused) return { error: 'Pick an option, or refuse the suggested one with a reason.' };
  return { uid: d.uid, id: d.id, by: personId, at: today, ...(option && { value: option.value }), ...(why && !refused && { why }), ...(refused && { refused }) };
}

const MARKER = /<!-- appmap:answer v1 (\{.*?\}) -->/gs;

/** The review comment: a line for people, and the answer as data for the agent and for AppMap to read back. */
export function answerComment(a: AppAnswer, d: Decision, name: string): string {
  const lines = [`**${name} answered ${a.id}** (${d.title}) in AppMap.`];
  if (a.value !== undefined) lines.push(`Answer: ${answerLabel(d, a.value)}`);
  if (a.why) lines.push(`Why: ${a.why}`);
  if (a.refused) lines.push(`Refused the suggested option (${answerLabel(d, a.refused.value)}): ${a.refused.why}`);
  lines.push('', 'The agent writes this into the decision file. The merge gate stays red until then.');
  // `-->` in a reason must not end the comment early.
  lines.push(`<!-- appmap:answer v1 ${JSON.stringify(a).replace(/--/g, '-\\u002d')} -->`);
  return lines.join('\n');
}

/**
 * The answers in the reviews of a pull request, oldest first. Only reviews by AppMap's own GitHub App count: anyone who
 * can comment on the pull request could write the marker. A later answer to the same decision replaces an earlier one.
 */
export function parseAnswers(reviews: ReadonlyArray<{ body?: string | null; user?: { login?: string; type?: string } | null }>, botLogin: string): AppAnswer[] {
  const out = new Map<string, AppAnswer>();
  for (const r of reviews) {
    if (r.user?.type !== 'Bot' || r.user.login?.toLowerCase() !== botLogin.toLowerCase()) continue;
    for (const m of (r.body ?? '').matchAll(MARKER)) {
      try {
        const a = JSON.parse(m[1]) as AppAnswer;
        if (typeof a.uid === 'string' && typeof a.id === 'string' && typeof a.by === 'string' && typeof a.at === 'string') out.set(a.uid, a);
      } catch {}
    }
  }
  return [...out.values()];
}

const yaml = (v: AnswerValue) => (typeof v === 'number' ? String(v) : JSON.stringify(v));

/** The after-review prompt (#43): the developer hands it to their agent, which writes the answers on the branch. */
export function afterReviewPrompt(repo: string, pr: number, branch: string, answers: readonly AppAnswer[]): string {
  const lines = [
    `Pull request #${pr} in ${repo} (branch ${branch}) has answers that people gave in AppMap. AppMap posted each one on the pull request as a review comment. Write them into the decision files on the branch, then make the code match.`,
    '',
    `1. Check out the branch ${branch} and pull it.`,
    '2. For each answer, edit the decision file. Write the values exactly as given. Do not change an answer, and do not add a reason that the person did not give.',
  ];
  for (const a of answers) {
    lines.push(`   - ${a.id} (.map/decisions/${a.uid}.yaml):`);
    if (a.value !== undefined) {
      const why = a.why ? `, why: ${JSON.stringify(a.why)}` : '';
      lines.push(`     answer: { value: ${yaml(a.value)}, by: ${a.by}, at: "${a.at}"${why}, recorded_by: <your agent id from people in .map/appmap.yaml> }`);
    }
    if (a.refused) {
      lines.push(`     refused: add { value: ${yaml(a.refused.value)}, why: ${JSON.stringify(a.refused.why)}, by: ${a.by}, at: "${a.at}", recorded_by: <your agent id> }`);
      if (a.value === undefined) lines.push('     There is no answer yet: make the change that the reason asks for, and propose another option (keep `proposed`, with a new value and why).');
    }
  }
  lines.push(
    '3. Where an answer is not the suggested option, change the code to match the answer.',
    '4. Run `map validate` and `map gate`, and fix every error. The gate passes when each proposal has an answer.',
    '5. Commit and push. In the pull request description, list the answers that you recorded. Do not merge.',
  );
  return lines.join('\n');
}
