import type { AnswerValue, AppMap, Decision } from './types.js';
import { controlFor } from './control.js';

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

/** The next free `D-` number. */
export function nextDecisionId(decisions: readonly Decision[]): string {
  const max = Math.max(0, ...decisions.map(d => Number(/^D-(\d+)$/.exec(d.id)?.[1] ?? 0)));
  return `D-${max + 1}`;
}
