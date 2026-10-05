import type { AnswerValue, AppMap, Decision } from './types.js';
import { controlFor, personName } from './control.js';

// Decisions are an append-only log of questions and answers. Answering an open question fills its answer;
// changing an answer adds a new decision that `supersedes` the old one (by uid). The links form chains,
// and `reduceDecisions` folds the log into the state agents act on: the head of each chain.

export type DecisionState = 'answered' | 'proposed' | 'open';

export const decisionState = (d: Decision): DecisionState => (d.answer ? 'answered' : d.proposed ? 'proposed' : 'open');

export interface DecisionLog {
  /** The head of every chain, in log order. Includes open and proposed questions; check `decisionState`. */
  current: Decision[];
  /** uid → uid of the decision that replaced it. */
  supersededBy: Map<string, string>;
  /** Every decision by uid. */
  byUid: Map<string, Decision>;
}

/** Folds the log. Links to unknown uids, forks and loops are ignored here; `validate` reports them. */
export function reduceDecisions(decisions: readonly Decision[]): DecisionLog {
  const byUid = new Map(decisions.map(d => [d.uid, d]));
  const supersededBy = new Map<string, string>();
  for (const d of decisions) {
    const prev = d.supersedes;
    if (!prev || prev === d.uid || !byUid.has(prev) || supersededBy.has(prev)) continue;
    supersededBy.set(prev, d.uid);
  }
  return { current: decisions.filter(d => !supersededBy.has(d.uid)), supersededBy, byUid };
}

export const reduceMapDecisions = (map: AppMap) => reduceDecisions(map.decisions.map(d => d.data));

// Decision ids (spec 6c). A decision raised during a ticket is `D-{ticket}-{n}`: `D-43-1` for GitHub issue 43,
// `D-ENG-123-1` for tracker key ENG-123. Two branches cannot make the same id. Without a ticket it is `D-n`.

const DECISION_ID = /^D-(?:(\d+|[A-Z][A-Z0-9]*-\d+)-)?(\d+)$/;

/** `{ n }` for `D-12`, `{ ticket: '43', n: 1 }` for `D-43-1`, `{ ticket: 'ENG-123', n: 1 }` for `D-ENG-123-1`; null otherwise. */
export function parseDecisionId(id: unknown): { ticket?: string; n: number } | null {
  const m = typeof id === 'string' ? DECISION_ID.exec(id) : null;
  return m ? { ticket: m[1], n: Number(m[2]) } : null;
}

/** Plain `D-n` first, by number. Then by ticket (issue numbers in order, then tracker keys), then by number in the ticket. */
export function compareDecisionIds(a: string, b: string): number {
  const pa = parseDecisionId(a), pb = parseDecisionId(b);
  if (!pa || !pb) return pa ? -1 : pb ? 1 : a.localeCompare(b);
  if (pa.ticket !== pb.ticket) {
    if (!pa.ticket) return -1;
    if (!pb.ticket) return 1;
    return pa.ticket.localeCompare(pb.ticket, 'en', { numeric: true });
  }
  return pa.n - pb.n;
}

/** Whether `url` is the ticket of a `D-{ticket}-{n}` id: issue or pull request 43 for `43`, a URL with the key for `ENG-123`. */
export function ticketMatchesUrl(ticket: string, url: string): boolean {
  if (/^\d+$/.test(ticket)) return new RegExp(`/(issues|pull)/${ticket}(?:[/?#]|$)`).test(url);
  return url.toUpperCase().includes(ticket);
}

/** A decision by uid or by its `D-` id. */
export function findDecision(log: DecisionLog, ref: string): Decision | undefined {
  return log.byUid.get(ref) ?? [...log.byUid.values()].find(d => d.id.toLowerCase() === ref.toLowerCase());
}

/** The whole chain that `uid` belongs to, oldest first. Stops on a loop. */
export function decisionChain(log: DecisionLog, uid: string): Decision[] {
  const seen = new Set<string>();
  let root = log.byUid.get(uid);
  while (root?.supersedes && log.byUid.has(root.supersedes) && !seen.has(root.uid)) {
    seen.add(root.uid);
    root = log.byUid.get(root.supersedes);
  }
  const chain: Decision[] = [];
  const walked = new Set<string>();
  for (let d = root; d && !walked.has(d.uid); d = log.byUid.get(log.supersededBy.get(d.uid) ?? '')) {
    walked.add(d.uid);
    chain.push(d);
  }
  return chain;
}

/** The answers a question accepts: `yes`/`no`, option ids, or levels 1..n. */
export function answerOptions(d: Decision): Array<{ value: AnswerValue; label: string }> {
  const { type, criteria } = d.question;
  if (type === 'noul') return [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }];
  if (type === 'choice' && criteria && typeof criteria === 'object' && !Array.isArray(criteria)) {
    return Object.entries(criteria).map(([value, label]) => ({ value, label }));
  }
  if (type === 'score' && Array.isArray(criteria)) return criteria.map((label, i) => ({ value: i + 1, label }));
  return [];
}

/** "Yes", the chosen option's description, or the level's text. */
export function answerLabel(d: Decision, value: AnswerValue | undefined): string {
  if (value === undefined) return 'no answer yet';
  return answerOptions(d).find(o => String(o.value) === String(value))?.label ?? String(value);
}

/** Who must answer: the explicit assignee, else whoever decides the scope (the global owner for global ones). */
export function assigneeFor(map: AppMap, d: Decision): string | undefined {
  if (d.assignee) return d.assignee;
  const { developer, stakeholder } = map.control;
  if (d.scope === 'global') return stakeholder ?? developer;
  return controlFor(map, d.scope).decides === 'stakeholder' ? (stakeholder ?? developer) : developer;
}

/** What a decision session needs to know about one open question. The web app's decision view has this shape. */
export interface DecisionBrief {
  uid: string;
  id: string;
  title: string;
  question: string;
  options: Array<{ value: AnswerValue; label: string }>;
  proposed?: { label: string; by: string; why?: string };
  scope: string;
  scopeTitle: string;
}

export function decisionBrief(d: Decision, personName: (id?: string) => string): DecisionBrief {
  return {
    uid: d.uid,
    id: d.id,
    title: d.title,
    question: d.question.instructions,
    options: answerOptions(d),
    proposed: d.proposed && { label: answerLabel(d, d.proposed.value), by: personName(d.proposed.by), why: d.proposed.why },
    scope: d.scope,
    scopeTitle: d.scope === 'global' ? 'Whole app' : d.scope,
  };
}

/**
 * A prompt that opens a decision session in any agent harness: the agent explains each open question with
 * context from the code, recommends an answer, and records only what the person decides.
 */
export function decisionSessionPrompt(
  repo: string,
  questions: readonly DecisionBrief[],
  person: { id?: string; name: string },
  date: string,
  cli = 'map'
): string {
  const by = person.id ? `by: ${person.id}` : `by: the person id of ${person.name} in .map/appmap.yaml (ask me if there is none; do not guess)`;
  const lines = [
    `Help me decide open AppMap decisions in ${repo}. I am ${person.name}. Take them one at a time, in this order:`,
    '',
  ];
  questions.forEach((q, i) => {
    const value = (v: AnswerValue) => (typeof v === 'number' ? String(v) : `"${v}"`);
    lines.push(`${i + 1}. ${q.id} ${q.title} (scope ${q.scope}; file .map/decisions/${q.uid}.yaml)`);
    lines.push(`   Question: ${q.question}`);
    lines.push(`   Options: ${q.options.map(o => `${value(o.value)} = ${o.label}`).join(' | ')}`);
    if (q.proposed) {
      const label = /[.!?]$/.test(q.proposed.label) ? q.proposed.label : `${q.proposed.label}.`;
      lines.push(`   Suggested by ${q.proposed.by}: ${label}${q.proposed.why ? ` Their reason: ${q.proposed.why}` : ''}`);
    }
  });
  lines.push(
    '',
    'For each question:',
    `- Read the code it is about first (run \`${cli} pack <scope>\`, then open the entry files). Do not change any code.`,
    '- Explain in a few plain sentences what the question is about and what each option would mean in this code, with the tradeoffs. Give your recommendation and why, and say what you could not check.',
    '- Then ask me. I can answer, ask for more context or other options, or skip. Wait for my answer before the next question.',
    `- Record only the answers that I give. In the decision file, add answer: { value, ${by}, at: ${date} }. Add why only with the reason that I said, in my words. Never answer for me; a skipped question stays open.`,
    '- If an answer needs a code change, do not change the code. Open a ticket for it (a GitHub issue with `gh issue create`, unless I say the project uses another tracker): put the decision id and the answer in the title, and in the body the answer, what must change, how to check it, and a link to the decision file. Then add follow_up: <ticket URL> to the decision. Tell me the ticket.',
    '- If I want an option that is not in the list, say so: the question needs a new option first, so change the question in the file, then record the answer.',
    '',
    `After the last question, run \`${cli} validate\` and fix every error. Then open a pull request with the answers, the follow-up tickets, and a proof bundle (\`${cli} proof zone:map-files\`).`
  );
  return lines.join('\n');
}

/** "#27" for a GitHub issue or pull request URL; the URL itself otherwise. */
export function followUpLabel(url: string): string {
  const m = /github\.com\/[^/]+\/[^/]+\/(?:issues|pull)\/(\d+)/.exec(url);
  return m ? `#${m[1]}` : url;
}

/** `{ owner, repo, number }` for a GitHub issue URL. */
export function githubIssueRef(url: string): { owner: string; repo: string; number: number } | null {
  const m = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/.exec(url);
  return m ? { owner: m[1], repo: m[2], number: Number(m[3]) } : null;
}

// A change that contradicts a recorded decision adds an open question that supersedes it (D-34).
// In the pull request the change must be accepted (the person who decides answers the new decision) or rejected,
// so `validate` fails while such a question is open, and the proof bundle lists it (D-35).

/** Open questions that supersede an answered decision: one per chain, at its head. */
function contradictions(map: AppMap) {
  const log = reduceMapDecisions(map);
  return map.decisions.flatMap(({ file, data: open }) => {
    if (open.answer || log.supersededBy.has(open.uid)) return [];
    // A fork or a loop is a validate error of its own: only a chain that reaches this head counts.
    const chain = decisionChain(log, open.uid);
    const answered = chain.at(-1) === open ? chain.filter(d => d.answer).pop() : undefined;
    if (!answered) return [];
    return [{ open, answered, file, decider: personName(map, assigneeFor(map, open)) }];
  });
}

/** The `map validate` errors: a pull request with one of these cannot pass. */
export function contradictionErrors(map: AppMap): string[] {
  return contradictions(map).map(
    c =>
      `${c.file} [supersedes]: ${c.open.id} is an open question that replaces ${c.answered.id}, an answered decision (the change contradicts it). ` +
      `To accept the change, ${c.decider} answers ${c.open.id}. Otherwise the change is rejected: remove ${c.open.id} and the code that goes against ${c.answered.id}.`
  );
}

/** The proof bundle line: the contradicted decisions, and who must accept or reject each change. */
export function contradictionLine(map: AppMap): string {
  const list = contradictions(map);
  if (list.length === 0) return '**Contradicted decisions:** none';
  return `**Contradicted decisions:** ${list
    .map(c => `${c.open.id} replaces ${c.answered.id} (${c.answered.title}) and is open. ${c.decider} accepts it (answers ${c.open.id}) or rejects the change.`)
    .join(' ')} \`map validate\` fails until then.`;
}

// The merge gate (spec 5b): no open proposal reaches the default branch. A CI check runs `map gate` on every pull
// request. It reads the decision files, so it does not depend on the agent marking its own work.

/** Whether a person refused this option of the decision. */
export const refused = (d: Decision, value: AnswerValue) => (d.refused ?? []).some(r => String(r.value) === String(value));

/** Proposals with no answer and not refused: the head of a chain that has `proposed` and no `answer`. */
export function openProposals(map: AppMap): Array<{ file: string; decision: Decision; decider: string }> {
  const log = reduceMapDecisions(map);
  return map.decisions
    .filter(({ data: d }) => d.proposed && !d.answer && !refused(d, d.proposed.value) && !log.supersededBy.has(d.uid))
    .map(({ file, data: d }) => ({ file, decision: d, decider: personName(map, assigneeFor(map, d)) }));
}

/**
 * The `map gate` report: one line for each open proposal, and what makes the check pass. A file that does not load is
 * not in `map.decisions`, so it fails the gate too: the gate cannot see a proposal in it.
 */
export function gateLines(map: AppMap): string[] {
  const broken = map.errors
    .filter(e => e.fatal)
    .map(e => `${e.file}: does not load (${e.error.split('\n')[0]}). The gate cannot read the decisions in it. Fix it, then run \`map validate\`.`);
  return [...broken, ...openProposals(map).map(
    ({ file, decision: d, decider }) =>
      `${file}: ${d.id} ${d.title} is a proposal by ${personName(map, d.proposed!.by)} with no answer. ` +
      `${decider} answers it (the proposed option or another one), or refuses the proposed option (refused, with the reason). ` +
      `After a refusal, the agent changes the code to match the answer.`
  )];
}
