import type { Decider } from '@appmap/core';

// Edits made in the web app never write to git. They become a prompt that the developer's agent applies,
// so the repo stays the source of truth and every change goes through validation and a pull request.

export type EditField = 'title' | 'what' | 'reach' | 'surface' | 'appears_in' | 'audiences';

/** Fields whose value is a comma-separated list of ids. */
export const LIST_FIELDS: ReadonlySet<EditField> = new Set(['appears_in', 'audiences']);

export type MapEdit =
  | { type: 'set'; key: string; title: string; field: EditField; from?: string; to: string }
  /** `decides: null` removes the node's own critical mark. */
  | { type: 'mark'; key: string; title: string; from: Decider | null; decides: Decider | null }
  | { type: 'always-ask'; text: string }
  /**
   * A person answers an open question, or (`change`) replaces an existing answer with a new decision
   * that supersedes it. `value` is `yes`/`no`, an option id, or a level.
   */
  | { type: 'answer'; uid: string; id: string; title: string; value: string | number; label: string; why?: string; change?: boolean }
  /** The developer grants or revokes a catalog tool. */
  | { type: 'tool'; id: string; name: string; verdict: 'grant' | 'revoke' };

/** Who is making the edits: a person in `.map/appmap.yaml`, or only a GitHub login. */
export interface EditActor {
  personId?: string;
  name: string;
  login?: string;
}

const identity = (e: MapEdit) =>
  e.type === 'set' ? `set:${e.key}:${e.field}` : e.type === 'mark' ? `mark:${e.key}` : e.type === 'answer' ? `answer:${e.uid}` : e.type === 'tool' ? `tool:${e.id}` : `ask:${e.text}`;

/** Adds `edit`, replacing an earlier edit of the same thing. An edit back to the original value cancels it. */
export function addEdit(edits: readonly MapEdit[], edit: MapEdit): MapEdit[] {
  const previous = edits.find(e => identity(e) === identity(edit));
  const rest = edits.filter(e => identity(e) !== identity(edit));
  // Keep the first `from`, so "a → b → a" reads as no change.
  const merged =
    previous && previous.type === edit.type && 'from' in previous && 'from' in edit ? ({ ...edit, from: previous.from } as MapEdit) : edit;
  const unchanged =
    (merged.type === 'set' && (merged.from ?? '') === merged.to) || (merged.type === 'mark' && merged.from === merged.decides);
  return unchanged ? rest : [...rest, merged];
}

const quote = (s: string) => `"${s.replace(/\s+/g, ' ').trim()}"`;
/** A quoted value that ends a sentence: no extra full stop after a quote that already ends with one. */
const quoteEnd = (s: string) => (/[.!?]$/.test(s.trim()) ? quote(s) : `${quote(s)}.`);
const DECIDES_TEXT: Record<Decider, string> = {
  stakeholder: 'critical; the stakeholder decides',
  developer: 'critical; the developer decides',
  'off-limits': 'off limits to agents',
};

function describe(e: MapEdit, who: string): string {
  if (e.type === 'always-ask') return `Add an always-ask item: ${quoteEnd(e.text)}`;
  if (e.type === 'tool') {
    return e.verdict === 'grant'
      ? `In .map/tools.yaml, grant the tool ${e.id} (${quote(e.name)}): set status: granted, and add granted_by and granted_at for the person below.`
      : `In .map/tools.yaml, revoke the tool ${e.id} (${quote(e.name)}): set status: missing, and remove granted_by and granted_at.`;
  }
  if (e.type === 'answer') {
    const value = typeof e.value === 'number' ? String(e.value) : `"${e.value}"`;
    const reason = e.why ? `, and why: ${quote(e.why)} (their words)` : ' (they gave no reason, so leave out why)';
    if (e.change) {
      return `Change the answer to ${e.id} (${quote(e.title)}) to ${quoteEnd(e.label)} Do not edit ${e.id}: add a new file .map/decisions/<new UUID>.yaml with the next free D-number, the same title, question and scope, supersedes: ${e.uid}, and answer value ${value}, by and at for the person below${reason}.`;
    }
    return `Answer ${e.id} (${quote(e.title)}) with ${quoteEnd(e.label)} In .map/decisions/${e.uid}.yaml, add answer with value ${value}, by and at for the person below${reason}. Keep any proposed answer as it is.`;
  }
  const target = `${e.key} (${quote(e.title)})`;
  if (e.type === 'mark') {
    if (!e.decides) return `${target}: remove its critical mark. The developer decides it from now on.`;
    return `${target}: mark it ${DECIDES_TEXT[e.decides]}${e.from ? ` (it was ${DECIDES_TEXT[e.from]})` : ''}.`;
  }
  const was = e.from ? ` (it was ${quote(e.from)})` : '';
  if (LIST_FIELDS.has(e.field)) {
    const list = (v?: string) => `[${v ?? ''}]`;
    return `${target}: set ${e.field} to ${e.to ? list(e.to) : '[] (remove its own list, so it uses its surface\'s)'}${e.from !== undefined ? ` (it was ${list(e.from)})` : ''}.`;
  }
  if (e.field === 'surface') return `${target}: move it to surface:${e.to}${e.from ? ` (it was surface:${e.from})` : ''}.`;
  return `${target}: set ${e.field} to ${quote(e.to)}${was}.`;
}

export function buildEditPrompt(repo: string, edits: readonly MapEdit[], actor: EditActor | null, date: string): string {
  const control = edits.some(e => e.type !== 'set');
  const who = actor?.name ?? 'The person';
  const lines = [
    `Update the AppMap map of ${repo} (the .map/ directory). These changes come from the AppMap web app:`,
    '',
    ...edits.map((e, i) => `${i + 1}. ${describe(e, who)}`),
    '',
  ];
  if (control) {
    if (actor?.personId) {
      lines.push(`Record the control changes and answers with by: ${actor.personId} and at: ${date}. ${actor.name} made these calls in the web app.`);
    } else {
      const named = actor ? `${actor.name}${actor.login ? ` (GitHub @${actor.login})` : ''}` : 'an unknown person';
      lines.push(
        `Record the control changes with at: ${date}. ${named} made these calls in the web app, but is not in people in .map/appmap.yaml. Ask the developer which person id to use for by. Do not guess.`
      );
    }
    lines.push('');
  }
  lines.push(
    'Change only these things. Keep the meaning of the new text, and rewrite it in ASD-STE100 Simplified Technical English if it needs it.',
    'Run `map validate` and fix every error. Then open a pull request with a proof bundle: run `map proof module:map-files` and fill it in.'
  );
  return lines.join('\n');
}

/** Prompt limits of the deep links: Claude Code CLI 5,000 characters, Claude desktop about 14,000. */
export const CLI_PROMPT_LIMIT = 5000;
export const DESKTOP_PROMPT_LIMIT = 14000;

/** Opens Claude Code in the repo's local clone with the prompt filled in. The developer reviews it and presses Enter. */
export const claudeCliLink = (repo: string, prompt: string) =>
  `claude-cli://open?repo=${encodeURIComponent(repo)}&q=${encodeURIComponent(prompt)}`;

/** Opens a new session in the Claude desktop app's Code tab with the prompt filled in. */
export const claudeDesktopLink = (prompt: string) => `claude://code/new?q=${encodeURIComponent(prompt)}`;
