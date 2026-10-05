import type { AppMap } from './types.js';
import { controlFor, deciderLabel, strictest } from './control.js';
import { proofPlan, resolveSubject } from './packer.js';
import { scopeFeatures, subjectTitle } from './flows.js';
import { contradictionLine } from './decisions.js';

// The proof bundle goes in the pull request description, between these markers, so the web app can find it later.
export const PROOF_START = '<!-- appmap:proof v1 -->';
export const PROOF_END = '<!-- /appmap:proof -->';

// Summaries are made locally, by the developer's agent, and written into the pull request description, not the repo
// (spec 4d). The web app reads them from GitHub when it shows a page and stores nothing. Each sits between markers
// with a fixed shape, so `parsePlainSummary` and `parseUsage` read them back.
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

const between = (body: string, start: string, end: string) => {
  const i = body.indexOf(start);
  const j = body.indexOf(end, i + start.length);
  return i === -1 || j === -1 ? null : body.slice(i + start.length, j);
};

/** The plain summary text from a pull request description, or null when it has none (or only the placeholder). */
export function parsePlainSummary(body: string): string | null {
  const block = between(body, SUMMARY_START, SUMMARY_END);
  const text = block?.replace(/^\s*## Plain summary\s*/, '').trim();
  return text && !/^<.*>$/s.test(text) ? text : null;
}

export interface UsageSession {
  session: string;
  start: string;
  end: string;
  /** null when the agent tool does not give it. */
  tokens: number | null;
  /** Minutes, or null when unknown. */
  agentMinutes: number | null;
  stepIns: number | null;
}

const count = (s: string) => (/^\d[\d,_ ]*$/.test(s) ? Number(s.replace(/[,_ ]/g, '')) : null);
/** "42m", "1h 5m", "65" → minutes. */
function minutes(s: string): number | null {
  const m = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m?)?$/i.exec(s.trim());
  return m && (m[1] || m[2]) ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : null;
}

/** The usage rows from a pull request description. Placeholder rows and malformed rows are left out. */
export function parseUsage(body: string): UsageSession[] {
  const block = between(body, USAGE_START, USAGE_END);
  if (!block) return [];
  return block
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('|') && !/^\|\s*(Session|-)/.test(line))
    .map(line => line.slice(1, line.endsWith('|') ? -1 : undefined).split('|').map(c => c.trim()))
    .filter(cells => cells.length >= 6 && !cells.some(c => /^<.*>$/.test(c)))
    .map(([session, start, end, tokens, time, stepIns]) => ({ session, start, end, tokens: count(tokens), agentMinutes: minutes(time), stepIns: count(stepIns) }));
}

/**
 * What a pull request description needs from the agent: the plain summary, the proof bundle and the usage summary.
 * Missing proof is pre-filled with the reason.
 */
export function proofTemplate(map: AppMap, targets: readonly string[], commit?: string): string {
  const subjects = targets.map(t => {
    const s = resolveSubject(map, t);
    if (!s) throw new Error(`Not found: ${t}. Run \`map pack\` with no target to list parts and zones.`);
    return s;
  });
  const title = (subject: string) => `${subjectTitle(map, subject)} (${subject})`;
  const zones = new Set<string>();
  for (const s of subjects) {
    const [kind, id] = s.split(':', 2);
    if (kind === 'zone') zones.add(id);
    if (kind === 'feature') for (const z of map.features.find(f => f.data.id === id)?.data.zones ?? []) zones.add(z);
    if (kind === 'flow') for (const f of scopeFeatures(map, s)) for (const z of f.zones ?? []) zones.add(z);
  }

  const control = strictest(subjects.flatMap(s => controlFor(map, s).marks));
  const critical =
    control.decides === 'stakeholder'
      ? `yes. ${deciderLabel(map, 'stakeholder')} decides. The developer gets the stakeholder's call before approval.`
      : control.decides === 'off-limits'
        ? 'yes, off limits. Agents must not make this change.'
        : `${control.critical ? 'yes' : 'no'}. ${deciderLabel(map, 'developer')} approves from this proof.`;

  const plan = proofPlan(map);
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
    `**Zones:** ${[...zones].join(', ') || 'none'}`,
    `**Critical:** ${critical}`,
    '',
    `**Tests:** ${fill(plan.tests, `<which tests ran, and passed or failed> (\`${'how' in plan.tests ? plan.tests.how : ''}\`)`)}`,
    `**Preview:** ${fill(plan.preview, '<link to the change running>')}`,
    `**Screenshots:** ${fill(plan.screenshots, '<before and after, attached below; or "none: no visible change">')}`,
    contradictionLine(map),
    '**Not verified:** <anything you could not check, or "nothing">',
    '',
    `Proof for commit ${commit ?? '<sha>'}. Approve with \`gh pr review --approve --body "Approved from proof at <sha>"\`.`,
    PROOF_END,
    '',
    usageTemplate(),
  ].join('\n');
}
