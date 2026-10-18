import { randomUUID } from 'crypto';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { dump } from 'js-yaml';
import {
  answerOptions,
  parseDecisionId,
  person,
  QUESTION_TYPES,
  reduceMapDecisions,
  REVERSE_COSTS,
  validate as coreValidate,
  type AppMap,
  type Decision,
  type OptionCard,
  type QuestionType,
} from '@appmap/core';

// A proposal written by the plugin's MCP server (spec 5i): the same file an agent writes by hand when it records a call
// that a person owns (AGENTS.md, "Decisions"). It writes proposals only: never an answer.

/** The question as the decision file holds it: an agent that follows the ASK steps may send this shape. */
export interface QuestionInput {
  type?: QuestionType;
  instructions: string;
  criteria?: Record<string, string> | string[];
}

export interface ProposalInput {
  title: string;
  /** The question, complete enough to answer on its own: its text, or the `question` of the decision file. */
  question: string | QuestionInput;
  /** Can be left out when `question` carries it. */
  type?: QuestionType;
  /** choice: option id → description. score: levels, lowest first. noul: none. */
  criteria?: Record<string, string> | string[];
  /** `global`, or `feature:<id>`, `surface:<id>`, `module:<id>`, `flow:<id>`, `role:<id>`. */
  scope: string;
  /** The agent's person id in .map/appmap.yaml (a person with `agent: true`). */
  by: string;
  /** The recommended option, and why. */
  value: string | number;
  why: string;
  /** The decision card: tradeoffs of each option. */
  options?: Record<string, OptionCard>;
  /** The ticket that raised it: a GitHub issue number or a tracker key (ENG-123), and its URL. */
  ticket?: string;
  raised_in?: string;
  /** The uid of the answered decision that this change goes against (D-34). */
  supersedes?: string;
}

/** The next free id: `D-<ticket>-<n>` on a ticket, else `D-<n>`. */
export function nextDecisionId(map: AppMap, ticket?: string): string {
  const ids = map.decisions.map(d => parseDecisionId(d.data.id)).filter((p): p is NonNullable<typeof p> => p !== null);
  const same = ids.filter(p => (p.ticket ?? '') === (ticket ?? ''));
  const n = Math.max(0, ...same.map(p => p.n)) + 1;
  return ticket ? `D-${ticket}-${n}` : `D-${n}`;
}

/** The decision to write, or the reasons it cannot be written. */
export function buildProposal(map: AppMap, given: ProposalInput, today: string, uid: string = randomUUID()): Decision | { errors: string[] } {
  // The ASK steps describe the file: question { type, instructions, criteria }. Both shapes give the same decision.
  const q: QuestionInput = typeof given.question === 'string' ? { instructions: given.question } : (given.question ?? { instructions: '' });
  const input = { ...given, question: q.instructions ?? '', type: given.type ?? q.type, criteria: given.criteria ?? q.criteria };
  const errors: string[] = [];
  const agent = person(map, input.by);
  if (!agent?.agent) errors.push(`by: "${input.by}" is not an agent in people of .map/appmap.yaml. Agents propose; only a person answers.`);
  if (!input.type || !QUESTION_TYPES.includes(input.type)) errors.push(`type: one of ${QUESTION_TYPES.join(', ')}.`);
  if (!input.title?.trim() || !input.question.trim() || !input.why?.trim()) errors.push('title, question and why are required.');
  if (input.ticket !== undefined && !/^(\d+|[A-Z][A-Z0-9]*-\d+)$/.test(input.ticket)) errors.push('ticket: an issue number (43) or a tracker key (ENG-123).');
  if (input.supersedes && !reduceMapDecisions(map).byUid.has(input.supersedes)) errors.push(`supersedes: no decision has uid ${input.supersedes}.`);
  // `!input.type` is in errors already; it narrows the type for what follows.
  if (errors.length || !input.type) return { errors };

  const d: Decision = {
    uid,
    id: nextDecisionId(map, input.ticket),
    title: input.title.trim(),
    question: { type: input.type, instructions: input.question.trim(), ...(input.criteria && { criteria: input.criteria }) },
    scope: input.scope,
    ...(input.raised_in && { raised_in: input.raised_in }),
    ...(input.supersedes && { supersedes: input.supersedes }),
    proposed: { value: input.value, by: input.by, at: today, why: input.why.trim() },
    ...(input.options && { options: input.options }),
  };
  const values = answerOptions(d).map(o => String(o.value));
  if (!values.includes(String(input.value))) errors.push(`value: "${input.value}" is not an option (${values.join(', ') || 'none'}).`);
  const refused = reduceMapDecisions(map).byUid.get(input.supersedes ?? '')?.refused ?? [];
  if (refused.some(r => String(r.value) === String(input.value))) errors.push(`value: "${input.value}" was refused. Do not propose a refused option.`);
  for (const [key, card] of Object.entries(input.options ?? {})) {
    if (!values.includes(key)) errors.push(`options.${key}: not an option of the question.`);
    if (!card || !REVERSE_COSTS.includes(card.reverse?.cost)) errors.push(`options.${key}.reverse.cost: one of ${REVERSE_COSTS.join(', ')}.`);
  }
  return errors.length ? { errors } : d;
}

/** Writes the proposal to .map/decisions/<uid>.yaml and returns the validate errors for that file (none: it is good). */
export function writeProposal(root: string, map: AppMap, d: Decision): { file: string; errors: string[] } {
  const file = `.map/decisions/${d.uid}.yaml`;
  writeFileSync(join(root, file), dump(d, { lineWidth: 120, noRefs: true }));
  const withIt: AppMap = { ...map, decisions: [...map.decisions, { file: `decisions/${d.uid}.yaml`, data: d }] };
  return { file, errors: coreValidate(withIt).errors.filter(e => e.includes(d.uid) || e.includes(d.id)) };
}
