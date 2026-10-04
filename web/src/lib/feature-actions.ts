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

const LEVEL_LABEL = { feature: 'this feature', zone: 'its code zone', surface: 'its surface', global: 'the whole app' } as const;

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
 * What the person does about a decision the change goes against (D-34): answer a new decision that supersedes it
 * now, or postpone, so the open question goes in the issue. Only the person who decides the area answers;
 * anyone else's answer is a proposal that waits for them.
 */
export type ContradictionChoice = { kind: 'postpone' } | { kind: 'answer'; value: string | number; why?: string };

/** Who suggests the change: a person in `.map/appmap.yaml`, or only a name. The web app's EditActor has this shape. */
export interface Requester {
  personId?: string;
  name: string;
}

export interface ChangeRequestOptions {
  /** By decision uid. A marked decision with no choice is postponed. */
  choices?: Readonly<Record<string, ContradictionChoice>>;
  requester?: Requester | null;
  /** YYYY-MM-DD, for the answer or the proposal. */
  today?: string;
}

/** Whether `requester` answers `d` (they decide its area) or only proposes. */
export const answersFor = (d: FeatureView['decisions'][number], requester?: Requester | null) =>
  Boolean(requester?.personId && d.assignee?.id === requester.personId);

const yamlValue = (v: string | number) => (typeof v === 'number' ? String(v) : JSON.stringify(v));

/** The new decision file for one contradicted decision, and what happens to it. */
function contradictionLines(d: FeatureView['decisions'][number], choice: ContradictionChoice, requester: Requester | null | undefined, today: string): string[] {
  const decider = d.assignee?.name ?? 'the person who decides';
  const option = choice.kind === 'answer' ? d.options.find(o => String(o.value) === String(choice.value)) : undefined;
  const why = choice.kind === 'answer' && choice.why?.trim() ? `, why: ${JSON.stringify(choice.why.trim())}` : '';
  const answers = choice.kind === 'answer' && answersFor(d, requester);
  const head =
    choice.kind === 'postpone'
      ? `**${d.id} ${d.title}:** postponed. The open question waits for ${decider}.`
      : answers
        ? `**${d.id} ${d.title}:** ${requester!.name} decides this area and answers now: ${option?.label ?? choice.value}`
        : `**${d.id} ${d.title}:** ${requester?.name ?? 'The person'} suggests ${JSON.stringify(option?.label ?? String(choice.value))}. Only ${decider} answers it, so the new decision waits for them.`;
  const value = choice.kind === 'answer' ? `{ value: ${yamlValue(choice.value)}, by: ${requester?.personId}, at: ${today}${why} }` : '';
  return [
    head,
    '',
    '```yaml',
    `# .map/decisions/<new UUID>.yaml: copy the question from ${d.id}`,
    'uid: <new UUID>',
    'id: <next free D-number>',
    `title: ${JSON.stringify(d.title)}`,
    `question: <the question of ${d.id}>`,
    `scope: ${d.scope}`,
    `supersedes: ${d.uid}`,
    ...(choice.kind !== 'answer' ? [] : answers ? [`answer: ${value}`] : requester?.personId ? [`proposed: ${value}`] : []),
    '```',
    '',
  ];
}

/**
 * A change request in plain words, with the feature's context, for the developer. `contradicts` holds the uids of the
 * answered decisions the person marked: the request then carries the always-ask warning (contradicts-decision) and,
 * for each one, the new decision that supersedes it, answered now or postponed (D-34).
 */
export function changeRequest(f: FeatureView, ref: RepoRef, description: string, contradicts: readonly string[], options: ChangeRequestOptions = {}): ChangeRequest {
  const text = description.trim();
  const marked = f.decisions.filter(d => d.answer && contradicts.includes(d.uid));
  const against = marked.map(d => ({ id: d.id, title: d.title }));
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const choiceFor = (uid: string): ContradictionChoice => options.choices?.[uid] ?? { kind: 'postpone' };
  const accepted = marked.every(d => {
    const c = choiceFor(d.uid);
    return c.kind === 'answer' && answersFor(d, options.requester);
  });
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
          accepted
            ? `> The person who decides answered a new decision that supersedes it. Add the decision below to the branch with the change.`
            : `> Do not change the code until the person who decides answers a new decision that supersedes it.`,
          '',
          `## Decisions this change goes against`,
          `Add each new decision to the branch. A pull request with an open question that supersedes an answered decision fails \`map validate\`: the person who decides answers it to accept the change, or the change is rejected.`,
          '',
          ...marked.flatMap(d => contradictionLines(d, choiceFor(d.uid), options.requester, today)),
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
    'Rules (answered decisions). Do not contradict them. If the task needs that, do not do that part, and record an open question (D-34):',
    `a new file in .map/decisions/ with the next free D-number, the same question and scope, \`supersedes: <old uid>\` (from \`map decisions <D-n>\`), no answer, and \`proposed\` with your agent id from people and why. Agents only propose (D-14).`,
    'Then `map validate` fails on purpose until the person who decides answers it. Open the pull request anyway and list the question in the proof bundle.',
    ...(rules.length ? decisionLines({ ...f, decisions: rules }) : ['- None recorded.']),
    ...(open.length ? ['', 'Open questions (not rules yet):', ...decisionLines({ ...f, decisions: open })] : []),
    '',
    `When you finish, add a proof bundle to the pull request: \`${DEFAULT_CLI} proof feature:${f.id}\`.`,
  ].join('\n');
}
