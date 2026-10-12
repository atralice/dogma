import { DEFAULT_ALWAYS_ASK, subjectTitle, type AppMap, type Decider } from '@appmap/core';
import { buildEditPrompt, type MapEdit } from './map-edits';

// The stakeholder takes a module back, hands one off, marks or un-marks critical, and adds always-ask items in the web app
// (spec 7, #95). The web app never writes to the repo. AppMap opens a GitHub issue under its own identity, so
// GitHub holds her request with her name and the time at once. The issue holds the prompt for the developer's agent, and
// it shows in the developer's Needs you ("send to your agent") and on the Tickets page. The agent writes the change into
// .map/control.yaml with a decision that she answered, so the merge gate sees her approval. Agents follow the change from
// that merge on.

/** The edits she can make: a critical mark (take back, hand off, mark, un-mark) and a new always-ask item. */
export type ControlEdit = Extract<MapEdit, { type: 'mark' } | { type: 'always-ask' }>;

/** The issue body marks a control request with this line. Only issues that AppMap opened count. */
export const CONTROL_MARKER = '<!-- appmap:control v1 -->';
const PROMPT_START = '<!-- appmap:control-prompt -->';
const PROMPT_END = '<!-- /appmap:control-prompt -->';
const MAX_ASK = 300;
const MARKABLE = new Set(['module', 'surface', 'feature']);

/** A control request that waits for the developer's agent: an open issue that AppMap opened. */
export interface ControlRequest {
  issue: number;
  url: string;
  title: string;
  /** When she asked: the issue's creation time. */
  at: string;
  /** The prompt for the developer's agent, with the issue lines. */
  prompt: string;
}

/** "Take back Core library", in plain words, for her and for the issue title. */
export function plainEdit(e: ControlEdit): string {
  if (e.type === 'always-ask') return `Always ask: "${e.text.trim()}"`;
  const { title } = e;
  if (e.decides === null) return `Not critical any more: ${title}`;
  if (e.decides === 'stakeholder') return `Take back ${title}`;
  if (e.decides === 'developer') return e.from === null ? `Mark ${title} critical, the developer decides` : `Hand off ${title} to the developer`;
  return `Off limits to agents: ${title}`;
}

/** Checks the edits against the default branch's map. Returns the edits to send, or what is wrong. */
export function checkControlEdits(map: AppMap, edits: readonly unknown[]): { edits: ControlEdit[] } | { error: string } {
  if (!Array.isArray(edits) || edits.length === 0) return { error: 'There are no changes to send.' };
  if (edits.length > 30) return { error: 'Send at most 30 changes at a time.' };
  const own = new Map((map.control.critical ?? []).map((m) => [m.subject, m.decides]));
  const out: ControlEdit[] = [];
  for (const raw of edits as Array<Partial<ControlEdit>>) {
    if (raw?.type === 'always-ask') {
      const text = typeof raw.text === 'string' ? raw.text.replace(/\s+/g, ' ').trim() : '';
      if (!text) return { error: 'An always-ask item needs text.' };
      if (text.length > MAX_ASK) return { error: `An always-ask item has at most ${MAX_ASK} characters.` };
      if ([...DEFAULT_ALWAYS_ASK, ...(map.control.always_ask ?? [])].some((i) => i.text.toLowerCase() === text.toLowerCase())) {
        return { error: `"${text}" is already on the always-ask list.` };
      }
      out.push({ type: 'always-ask', text });
      continue;
    }
    if (raw?.type !== 'mark' || typeof raw.key !== 'string') return { error: 'AppMap cannot send this change.' };
    const [kind, id] = raw.key.split(':', 2);
    const items = kind === 'module' ? map.modules : kind === 'surface' ? map.surfaces : kind === 'feature' ? map.features : [];
    if (!MARKABLE.has(kind) || !items.some((i) => i.data.id === id)) return { error: `There is no part or module ${raw.key}.` };
    const decides = raw.decides ?? null;
    // She never makes an area off limits: that is the developer's call about agents (the Control page).
    if (decides !== null && decides !== 'stakeholder' && decides !== 'developer') return { error: 'You can take back, hand off, mark or un-mark.' };
    const from = (own.get(raw.key) ?? null) as Decider | null;
    if (from === 'off-limits') return { error: `${subjectTitle(map, raw.key)} is off limits to agents. Only the developer changes that.` };
    if (from === decides) continue;
    out.push({ type: 'mark', key: raw.key, title: subjectTitle(map, raw.key), from, decides });
  }
  return out.length ? { edits: out } : { error: 'These changes are already in the map.' };
}

/** The issue AppMap opens for her request. `at` is when she sent it. */
export function controlIssue(map: AppMap, repo: string, edits: readonly ControlEdit[], person: { id: string; name: string }, at: Date): { title: string; body: string } {
  const date = at.toISOString().slice(0, 10);
  const time = at.toISOString().slice(0, 16).replace('T', ' ');
  const plain = edits.map(plainEdit);
  const title = `${person.name}: ${plain.join('; ')}`;
  const prompt = [
    buildEditPrompt(repo, edits, { personId: person.id, name: person.name }, date),
    '',
    `${person.name} made these calls in AppMap at ${time} UTC. ${person.name} decides this, so the merge gate needs a decision that ${person.name} answered:`,
    `add .map/decisions/<new UUID>.yaml with the id and raised_in below, title "Control changes by ${person.name}", question { type: noul, instructions: "Do these control changes apply? ${plain.join('; ').replace(/"/g, "'")}" }, scope global, and answer { value: "yes", by: ${person.id}, at: "${date}", recorded_by: <your agent id> }.`,
  ].join('\n');
  const body = [
    `${person.name} asked for these changes in AppMap on ${time} UTC:`,
    '',
    ...plain.map((p) => `- ${p}`),
    '',
    'They take effect for agents when the pull request that writes them into the map merges. Pick this issue on the Tickets page, or use Send to your agent in Needs you.',
    '',
    CONTROL_MARKER,
    PROMPT_START,
    '```text',
    prompt,
    '```',
    PROMPT_END,
  ].join('\n');
  return { title: title.length > 200 ? `${title.slice(0, 197)}...` : title, body };
}

/** The prompt for the developer's agent, with the lines that name the issue. */
export function controlPrompt(base: string, issue: number, url: string): string {
  return `${base}\nUse id D-${issue}-1 and raised_in: ${url}. The pull request says "Closes #${issue}".`;
}

/**
 * A control request from an open issue: only one that AppMap's own GitHub App opened (`appBot`, its `<slug>[bot]` login),
 * with the marker. Null otherwise: another bot, such as a GitHub Actions workflow, cannot put a prompt in her name.
 */
export function parseControlIssue(
  issue: { number: number; title: string; html_url: string; body?: string | null; created_at: string; user?: { type?: string; login?: string } | null },
  appBot: string,
): ControlRequest | null {
  const body = issue.body ?? '';
  if (issue.user?.type !== 'Bot' || !appBot || issue.user.login?.toLowerCase() !== appBot.toLowerCase() || !body.includes(CONTROL_MARKER)) return null;
  const start = body.indexOf(PROMPT_START);
  const end = body.indexOf(PROMPT_END);
  if (start === -1 || end < start) return null;
  const inner = body.slice(start + PROMPT_START.length, end);
  const prompt = inner.replace(/^\s*```text\s*\n/, '').replace(/\n```\s*$/, '').trim();
  if (!prompt) return null;
  return { issue: issue.number, url: issue.html_url, title: issue.title, at: issue.created_at, prompt: controlPrompt(prompt, issue.number, issue.html_url) };
}
