import { assigneeFor, decisionChain, personName, reduceMapDecisions } from '@appmap/core';
import type { AppMap, Decision } from '@appmap/core';

// A change that contradicts a recorded decision adds an open question that supersedes it (D-34).
// In the pull request the change must be accepted (the person who decides answers the new decision) or rejected,
// so `map validate` fails while such a question is open. Core is a critical zone (map check: ASK), so the CLI checks it here.

export interface Contradiction {
  /** The open question at the head of the chain. */
  open: Decision;
  /** The latest answered decision it replaces. */
  answered: Decision;
  /** Map-relative file of the open question. */
  file: string;
  /** Who must answer the open question. */
  decider: string;
}

/** Open questions that supersede an answered decision: one per chain, at its head. */
export function contradictions(map: AppMap): Contradiction[] {
  const log = reduceMapDecisions(map);
  const files = new Map(map.decisions.map(d => [d.data.uid, d.file]));
  return log.current.flatMap(open => {
    if (open.answer) return [];
    // A fork or a loop is a validate error of its own: only a chain that reaches this head counts.
    const chain = decisionChain(log, open.uid);
    const answered = chain.at(-1) === open ? chain.filter(d => d.answer).pop() : undefined;
    if (!answered) return [];
    return [{ open, answered, file: files.get(open.uid) ?? `decisions/${open.uid}.yaml`, decider: personName(map, assigneeFor(map, open)) }];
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
