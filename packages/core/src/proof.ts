import { coverageFor } from './coverage.js';
import type { AppMap } from './types.js';
import { controlFor, deciderLabel, strictest } from './control.js';
import { scopeFeatures, subjectTitle } from './flows.js';
import { contradictionLine } from './decisions.js';

/** One proof step: what to run or use, or why it can't be produced. */
export type ProofStep = { how: string } | { missing: string };

export interface ProofPlan {
  tests: ProofStep;
  preview: ProofStep;
  screenshots: ProofStep;
}

export function proofPlan(map: AppMap): ProofPlan {
  const cfg = map.tools.proof ?? {};
  const tool = (id: string | undefined, what: string): ProofStep => {
    if (!id) return { missing: `no ${what} tool in the catalog` };
    const t = map.tools.tools?.find(t => t.id === id);
    if (!t) return { missing: `${what} tool "${id}" is not in the catalog` };
    if (t.status !== 'granted') return { missing: `${t.name} is missing (not granted yet)` };
    if (t.who !== 'agents') return { missing: `${t.name} is for the developer only` };
    return { how: `${t.name}: ${t.how}` };
  };
  return {
    tests: cfg.tests?.length ? { how: ([] as string[]).concat(cfg.tests).join(' && ') } : { missing: 'no test command in tools.yaml' },
    preview: tool(cfg.preview, 'preview'),
    screenshots: tool(cfg.screenshots, 'screenshot'),
  };
}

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

/** The usage summary block (spec 5f): one row for each agent session on this pull request. */
export function usageTemplate(): string {
  return [
    USAGE_START,
    '## Usage',
    '',
    '| Session | Start | End | Tokens | Agent time | Step-ins |',
    '|---|---|---|---|---|---|',
    '| 1 | <YYYY-MM-DDTHH:MMZ> | <YYYY-MM-DDTHH:MMZ> | <whole number, or unknown> | <minutes, e.g. 42m> | <whole number> |',
    '',
    'Step-ins: each time the developer had to step in before the agent finished: answer a question, approve a permission, fix the direction, or restart. Counts and times only, never prompts or code.',
    USAGE_END,
  ].join('\n');
}

/**
 * What a pull request description needs from the agent: the plain summary, the proof bundle and the usage summary.
 * Missing proof is pre-filled with the reason.
 */
export function proofTemplate(map: AppMap, targets: readonly string[], commit?: string): string {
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
  const critical =
    control.decides === 'stakeholder'
      ? `yes. ${deciderLabel(map, 'stakeholder')} decides. The developer gets the stakeholder's call before approval.`
      : control.decides === 'off-limits'
        ? 'yes, off limits. Agents must not make this change.'
        : `${control.critical ? 'yes' : 'no'}. ${deciderLabel(map, 'developer')} approves from this proof.`;

  const plan = proofPlan(map);
  const e2e = [...new Set(subjects.flatMap(s => coverageFor(map, s).tests))].sort();
  const fill = (s: typeof plan.tests, prompt: string) => ('how' in s ? prompt : `none: ${s.missing}`);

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
    `**Tests:** ${fill(plan.tests, `<which tests ran, and passed or failed> (\`${'how' in plan.tests ? plan.tests.how : ''}\`)`)}`,
    `**Preview:** ${fill(plan.preview, '<link to the change running>')}`,
    `**Screenshots:** ${fill(plan.screenshots, '<before and after, attached below; or "none: no visible change">')}`,
    // A human sees what the agent tested, by part (#49): the step screenshots of the e2e tests of the changed parts.
    ...(e2e.length ? [`**E2E steps:** <the step screenshots of ${e2e.join(', ')}, attached below; or why there are none>`] : []),
    contradictionLine(map),
    // A change nobody asked for (#141): the modules of the change that its ticket does not name. A warning, not a block.
    '**Not in the ticket:** <the modules that `map check` names for the changed files and that the Map parts of the ticket do not name, or "none", or "the ticket names no parts">',
    '**Not verified:** <anything you could not check, or "nothing">',
    '',
    `Proof for commit ${commit ?? '<sha>'}. Approve with \`gh pr review --approve --body "Approved from proof at <sha>"\`.`,
    PROOF_END,
    '',
    usageTemplate(),
  ].join('\n');
}
