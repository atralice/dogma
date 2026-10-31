import { coverageFor } from './coverage.js';
import type { AppMap } from './types.js';
import { controlFor, deciderLabel, strictest } from './control.js';
import { scopeFeatures, subjectTitle } from './flows.js';
import { contradictionLine } from './decisions.js';

/** `feature:x`, `surface:x`, `module:x`, `flow:x`, or a bare id resolved as feature, then surface, then module, then flow. */
export function resolveSubject(map: AppMap, input: string): string | null {
  const has = (kind: string, id: string) =>
    (kind === 'feature' ? map.features : kind === 'surface' ? map.surfaces : kind === 'module' ? map.modules : kind === 'flow' ? map.flows : []).some(
      i => i.data.id === id
    );
  const i = input.indexOf(':');
  if (i !== -1) return has(input.slice(0, i), input.slice(i + 1)) ? input : null;
  const kind = ['feature', 'surface', 'module', 'flow'].find(k => has(k, input));
  return kind ? `${kind}:${input}` : null;
}

// The proof bundle goes in the pull request description, between these markers, so the web app can find it later.
export const PROOF_START = '<!-- appmap:proof v1 -->';
export const PROOF_END = '<!-- /appmap:proof -->';

// Summaries are made locally, by the developer's agent, and written into the pull request description, not the repo
// (spec 4d). The web app reads them from GitHub when it shows a page and stores nothing. Each sits between markers
// with a fixed shape, so a reader can find it.
export const SUMMARY_START = '<!-- appmap:summary v1 -->';
export const SUMMARY_END = '<!-- /appmap:summary -->';
export const USAGE_START = '<!-- appmap:usage v1 -->';
export const USAGE_END = '<!-- /appmap:usage -->';

/** The plain summary block: what changed, for a person who does not read code. English for now (spec 4b). */
export function summaryTemplate(): string {
  return [
    SUMMARY_START,
    '## Plain summary',
    '',
    '<What changed for the people who use the app, in a few plain English sentences, for a reader who does not read code. No file paths, no code words. Say what they will see or do differently, and what is not done.>',
    SUMMARY_END,
  ].join('\n');
}

/** One agent session in the usage table. Times are `YYYY-MM-DDTHH:MMZ`, agent time like `42m`. */
export interface UsageRow {
  start: string;
  end: string;
  tokens: number;
  agentTime: string;
  stepIns: number;
}

/**
 * The usage summary block (spec 5f): one row for each agent session on this pull request. With no rows, a row for the
 * agent to fill in.
 */
export function usageTemplate(rows: readonly UsageRow[] = []): string {
  return [
    USAGE_START,
    '## Usage',
    '',
    '| Session | Start | End | Tokens | Agent time | Step-ins |',
    '|---|---|---|---|---|---|',
    ...(rows.length
      ? rows.map((r, i) => `| ${i + 1} | ${r.start} | ${r.end} | ${r.tokens} | ${r.agentTime} | ${r.stepIns} |`)
      : ['| 1 | <YYYY-MM-DDTHH:MMZ> | <YYYY-MM-DDTHH:MMZ> | <whole number, or unknown: no transcript of this session was found> | <minutes, e.g. 42m> | <whole number> |']),
    '',
    // The agent pastes the table as it is: it never retypes the rows or writes unknown over a number (D-64).
    // A comment, so the instruction does not show in the pull request.
    ...(rows.length ? ['<!-- Paste this table as it is. Do not retype it or change a number. -->', ''] : []),
    'Step-ins: each time the developer had to step in before the agent finished: answer a question, approve a permission, fix the direction, or restart. Counts and times only, never prompts or code.',
    USAGE_END,
  ].join('\n');
}

/**
 * What a pull request description needs from the agent: the plain summary, the proof bundle and the usage summary.
 * The agent finds the tests as it finds the rest of the code: the template names no command (D-181-4).
 * `controlChanged`: the change edits `.map/control.yaml`, so it sets who decides. `usage`: the sessions that the CLI
 * found for the branch.
 */
export function proofTemplate(
  map: AppMap,
  targets: readonly string[],
  commit?: string,
  controlChanged = false,
  usage: readonly UsageRow[] = []
): string {
  const subjects = targets.map(t => {
    const s = resolveSubject(map, t);
    if (!s) throw new Error(`Not found: ${t}. Use an id from .map/features/, surfaces/, modules/ or flows/.`);
    return s;
  });
  const title = (subject: string) => `${subjectTitle(map, subject)} (${subject})`;
  const modules = new Set<string>();
  for (const s of subjects) {
    const [kind, id] = s.split(':', 2);
    if (kind === 'module') modules.add(id);
    if (kind === 'feature') for (const z of map.features.find(f => f.data.id === id)?.data.modules ?? []) modules.add(z);
    if (kind === 'flow') for (const f of scopeFeatures(map, s)) for (const z of f.modules ?? []) modules.add(z);
  }

  const control = strictest(subjects.flatMap(s => controlFor(map, s).marks));
  const stakeholderDecides = `${deciderLabel(map, 'stakeholder')} decides. The developer gets the stakeholder's call before approval.`;
  const critical =
    control.decides === 'off-limits'
      ? 'yes, off limits. Agents must not make this change.'
      : control.decides === 'stakeholder'
        ? `yes. ${stakeholderDecides}`
        : // A change to control.yaml sets who decides, so the stakeholder approves it (D-56).
          controlChanged
          ? `yes. The change sets who decides (control.yaml). ${stakeholderDecides}`
          : `${control.critical ? 'yes' : 'no'}. ${deciderLabel(map, 'developer')} approves from this proof.`;

  const e2e = [...new Set(subjects.flatMap(s => coverageFor(map, s).tests))].sort();

  const partsLine = subjects.length ? subjects.map(title).join(', ') : 'none: a change to the map or the repo setup only';
  return [
    summaryTemplate(),
    '',
    PROOF_START,
    '## Proof',
    '',
    '**Summary:** <What changed, in one or two sentences: the plain summary above, shorter.>',
    '',
    `**Parts:** ${partsLine}`,
    `**Modules:** ${[...modules].join(', ') || 'none'}`,
    `**Critical:** ${critical}`,
    '',
    '**Tests:** <which tests ran, and passed or failed>',
    '**Preview:** <link to the change running, or "none: <why>">',
    '**Screenshots:** <before and after, attached below; or "none: no visible change">',
    // A human sees what the agent tested, by part (#49): the step screenshots of the e2e tests of the changed parts.
    ...(e2e.length ? [`**E2E steps:** <the step screenshots of ${e2e.join(', ')}, attached below; or why there are none>`] : []),
    contradictionLine(map),
    '**Not verified:** <anything you could not check, or "nothing">',
    '',
    `Proof for commit ${commit ?? '<sha>'}. Approve with \`gh pr review --approve --body "Approved from proof at <sha>"\`.`,
    PROOF_END,
    '',
    usageTemplate(usage),
  ].join('\n');
}
