import type { AppMap, Decision } from './types.js';

// Decisions are an append-only log. A new decision never edits an old one: it `supersedes` it.
// The supersedes links form chains (linked lists, oldest first), and `reduceDecisions` folds the log
// into the state agents act on: the head of each chain.

export interface DecisionLog {
  /** The head of every chain: what holds now, in log order. Includes proposed ones; check `status`. */
  current: Decision[];
  /** id → the id of the decision that replaced it. */
  supersededBy: Map<string, string>;
  /** Every decision by id. */
  byId: Map<string, Decision>;
}

/** Folds the log. Entries that point at unknown ids, or that would fork or loop a chain, are ignored here; `validate` reports them. */
export function reduceDecisions(decisions: readonly Decision[]): DecisionLog {
  const byId = new Map(decisions.map(d => [d.id, d]));
  const supersededBy = new Map<string, string>();
  for (const d of decisions) {
    const prev = d.supersedes;
    if (!prev || prev === d.id || !byId.has(prev) || supersededBy.has(prev)) continue;
    supersededBy.set(prev, d.id);
  }
  return { current: decisions.filter(d => !supersededBy.has(d.id)), supersededBy, byId };
}

/** The whole chain that `id` belongs to, oldest first. Stops on a loop. */
export function decisionChain(log: DecisionLog, id: string): Decision[] {
  const seen = new Set<string>();
  let root = log.byId.get(id);
  while (root?.supersedes && log.byId.has(root.supersedes) && !seen.has(root.id)) {
    seen.add(root.id);
    root = log.byId.get(root.supersedes);
  }
  const chain: Decision[] = [];
  const walked = new Set<string>();
  for (let d = root; d && !walked.has(d.id); d = log.byId.get(log.supersededBy.get(d.id) ?? '')) {
    walked.add(d.id);
    chain.push(d);
  }
  return chain;
}

export const reduceMapDecisions = (map: AppMap) => reduceDecisions(map.decisions.map(d => d.data));
