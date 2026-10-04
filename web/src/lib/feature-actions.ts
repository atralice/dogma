import { DEFAULT_CLI } from '@appmap/core';
import type { FeatureView } from './glance';

// The next steps on a feature page (#38): ask about the feature, suggest a change, hand it to an agent.
// AppMap runs no model and no agent (spec non-goal; D-32). Each action builds text from the feature's map entry,
// decisions and code pointers, and hands it to the person's own agent or to the repo's issue tracker.

/** Where the feature lives: `owner/repo`, and the product name. */
export interface RepoRef {
  repo: string;
  name?: string;
}

const LEVEL_LABEL = { feature: 'this feature', zone: 'its code zone', surface: 'its surface', flow: 'its flow', role: 'its role', global: 'the whole app' } as const;

/** One line per decision: rules first (answered), then open questions, which are not rules. */
function decisionLines(f: FeatureView): string[] {
  if (f.decisions.length === 0) return ['- None recorded.'];
  return f.decisions.map(d =>
    d.answer
      ? `- ${d.id} ${d.title} (${LEVEL_LABEL[d.level]}): ${/[.!?]$/.test(d.answer.label) ? d.answer.label : `${d.answer.label}.`} Answered by ${d.answer.byline}.${d.answer.why ? ` Why: ${d.answer.why}` : ''}`
      : `- ${d.id} ${d.title} (${LEVEL_LABEL[d.level]}): open question, not a rule yet. ${d.question}`
  );
}

/** The feature's map entry, as plain lines an agent or a person can read. */
function entryLines(f: FeatureView, ref: RepoRef): string[] {
  const list = (items: Array<{ title: string }>, none: string) => (items.length ? items.map(i => i.title).join(', ') : none);
  return [
    `Feature: ${f.title} (feature:${f.id}) in ${ref.name ? `${ref.name}, ` : ''}${ref.repo}`,
    `What it does: ${f.what || 'not written yet'}`,
    `How a user gets there: ${f.reach || 'not recorded'}`,
    `Surface: ${f.surfaceTitle}. Flows: ${f.groupings.flows.length ? f.groupings.flows.map(x => `${x.title} (step ${x.step} of ${x.steps})`).join(', ') : 'none'}. Roles: ${list(f.groupings.roles, 'none recorded')}.`,
    `Code entry: ${f.entry.length ? f.entry.join(', ') : 'not recorded'}`,
    `Code zones: ${list(f.zones, 'none')}`,
    `Who decides: ${f.control.line}`,
    ...(f.marks.length ? [`Critical marks: ${f.marks.map(m => `${m.title} (${m.decides})`).join('; ')}`] : []),
  ];
}

/** Languages a person can pick for answers. `auto` answers in the language of the question. */
export const ANSWER_LANGUAGES = [
  { value: 'auto', label: 'Language of the question' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
] as const;
export type AnswerLanguage = (typeof ANSWER_LANGUAGES)[number]['value'];
const LANGUAGE_NAME: Record<Exclude<AnswerLanguage, 'auto'>, string> = { en: 'English', es: 'Spanish' };

/** A prompt that answers one question about the feature, in plain words, in the chosen language. */
export function askPrompt(f: FeatureView, ref: RepoRef, question: string, lang: AnswerLanguage = 'auto'): string {
  const language = lang === 'auto' ? 'in the language of the question' : `in ${LANGUAGE_NAME[lang]}`;
  return [
    `Answer a question about one feature of this app. The person who asks may not read code.`,
    `Answer ${language}, in plain words, in a few short sentences. Do not change any file.`,
    `Use the AppMap map entry and the decisions below, and read the code at the entry files to check them. For more, run \`${DEFAULT_CLI} pack feature:${f.id}\`.`,
    `If the answer comes from a decision, name it (for example D-12) and who answered it. If nothing here answers the question, say so. Do not guess.`,
    '',
    `Question: ${question.trim()}`,
    '',
    ...entryLines(f, ref),
    '',
    'Decisions that apply:',
    ...decisionLines(f),
  ].join('\n');
}

/** GitHub's new-issue links stop working near 8 KB; past this, the request is copied instead. */
export const ISSUE_URL_LIMIT = 7500;

export interface ChangeRequest {
  title: string;
  body: string;
  /** A prefilled new-issue page in the repo; absent when the text is too long for a link. */
  url?: string;
  /** The answered decisions the person said the change goes against. */
  contradicts: Array<{ id: string; title: string }>;
}

/**
 * A change request in plain words, with the feature's context, for the developer. `contradicts` holds the uids of the
 * answered decisions the person marked: the request then carries the always-ask warning (contradicts-decision).
 */
export function changeRequest(f: FeatureView, ref: RepoRef, description: string, contradicts: readonly string[]): ChangeRequest {
  const text = description.trim();
  const against = f.decisions.filter(d => d.answer && contradicts.includes(d.uid)).map(d => ({ id: d.id, title: d.title }));
  const first = text.split('\n')[0];
  const title = `${f.title}: ${first.length > 70 ? `${first.slice(0, 69)}…` : first}`;
  const body = [
    `## Requested change`,
    text,
    '',
    ...(against.length
      ? [
          `> [!WARNING]`,
          `> This change goes against ${against.map(d => `${d.id} (${d.title})`).join(', ')}. Always ask: the change contradicts a recorded decision.`,
          `> Do not change the code until the person who decides answers a new decision that supersedes it.`,
          '',
        ]
      : []),
    ...(f.control.critical ? [`**Control:** ${f.control.line}`, ''] : []),
    `## Feature`,
    ...entryLines(f, ref).map(l => `- ${l}`),
    '',
    `## Decisions that apply`,
    ...decisionLines(f),
    '',
    `Agents: run \`${DEFAULT_CLI} pack feature:${f.id}\` before you start, and \`map check\` before you change files.`,
  ].join('\n');
  const url = `https://github.com/${ref.repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  return { title, body, url: url.length <= ISSUE_URL_LIMIT ? url : undefined, contradicts: against };
}

/** A ready prompt for the developer's coding agent: the task, the files, the critical zones and the rules. */
export function agentPrompt(f: FeatureView, ref: RepoRef, task: string): string {
  const rules = f.decisions.filter(d => d.answer);
  const open = f.decisions.filter(d => !d.answer);
  return [
    `Work on feature:${f.id} (${f.title}) in ${ref.repo}.`,
    '',
    `Task: ${task.trim() || '<describe the change>'}`,
    '',
    `Before you start, run \`${DEFAULT_CLI} pack feature:${f.id}\`. Before you change files, run \`${DEFAULT_CLI} check <file>...\`: on ASK, stop and ask the developer; on REFUSE, do not change the file.`,
    '',
    ...entryLines(f, ref),
    '',
    'Rules (answered decisions). Do not contradict them; if the task needs that, stop and ask:',
    ...(rules.length ? decisionLines({ ...f, decisions: rules }) : ['- None recorded.']),
    ...(open.length ? ['', 'Open questions (not rules yet):', ...decisionLines({ ...f, decisions: open })] : []),
    '',
    `When you finish, add a proof bundle to the pull request: \`${DEFAULT_CLI} proof feature:${f.id}\`.`,
  ].join('\n');
}
