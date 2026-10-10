import type { AppMap, Decision } from './types.js';
import { checkFiles, controlFor, personName } from './control.js';
import { subjectTitle } from './flows.js';

// The stakeholder's approval (spec 6b, 7; D-96-2). Her answers to the decisions on the branch are her approval. The
// merge gate already fails while a proposal has no answer. This rule adds one check: a pull request that changes her
// parts must have a decision that she decides, so the change reaches her. It reads files only. The base map says what
// her parts are, so a pull request cannot change that for itself. A change that takes control or a decision away from
// her counts as a change to her parts (D-96-1).

const CONTROL_FILE = '.map/control.yaml';
const RANK: Record<string, number> = { developer: 0, stakeholder: 1, 'off-limits': 2 };

/**
 * True when the stakeholder decides this decision in the base map: global ones, those assigned to her, and those in a
 * part she decides. An `assignee` counts only when the base map has it (`trustAssignee`): a branch cannot move a decision
 * in her part away from her by naming someone else.
 */
function stakeholderDecides(base: AppMap, d: Decision, trustAssignee: boolean): boolean {
  const { stakeholder } = base.control;
  if (!stakeholder) return false;
  if (d.assignee === stakeholder) return true;
  if (d.assignee && trustAssignee) return false;
  return d.scope === 'global' || controlFor(base, d.scope).decides === 'stakeholder';
}

/** The parts and modules in `files` that the stakeholder decides, as map ids (`module:core`), read from the base map. */
export function stakeholderSubjects(base: AppMap, files: readonly string[]): string[] {
  const subjects = new Set<string>();
  for (const f of checkFiles(base, files).files) {
    for (const m of f.control.marks) if (m.decides === 'stakeholder') subjects.add(m.subject);
  }
  return [...subjects].sort();
}

/** The decisions that the branch adds or changes (D-21) and that the stakeholder decides, and hers that it removes. */
export function stakeholderDecisions(base: AppMap, head: AppMap): { changed: Decision[]; removed: Decision[] } {
  const before = new Map(base.decisions.map(({ data }) => [data.uid, data]));
  const after = new Set(head.decisions.map(({ data }) => data.uid));
  const changed = head.decisions
    .map(({ data }) => data)
    .filter(d => {
      const old = before.get(d.uid);
      if (old && JSON.stringify(old) === JSON.stringify(d)) return false;
      return stakeholderDecides(base, d, false) || (!!old && stakeholderDecides(base, old, true));
    });
  const removed = [...before.values()].filter(d => !after.has(d.uid) && stakeholderDecides(base, d, true));
  return { changed, removed };
}

/**
 * What the branch takes away from her in control.yaml: her marks (stakeholder or off-limits) that the head map removes
 * or makes weaker, and a change of the stakeholder or of her always-ask items. A head map whose control does not load
 * reads as empty, so it takes away everything.
 */
export function weakenedControl(base: AppMap, head: AppMap): { subjects: string[]; settings: boolean } {
  const headRank = new Map<string, number>();
  for (const m of head.control.critical ?? []) headRank.set(m.subject, Math.max(headRank.get(m.subject) ?? 0, RANK[m.decides] ?? 0));
  const subjects = new Set((base.control.critical ?? []).filter(m => m.decides !== 'developer' && (headRank.get(m.subject) ?? 0) < (RANK[m.decides] ?? 0)).map(m => m.subject));
  const headAsk = new Set((head.control.always_ask ?? []).map(i => JSON.stringify(i)));
  const settings = head.control.stakeholder !== base.control.stakeholder || (base.control.always_ask ?? []).some(i => !headAsk.has(JSON.stringify(i)));
  return { subjects: [...subjects].sort(), settings };
}

/**
 * The `map gate --base` line: none when the pull request does not touch her parts, or has a decision that she decides.
 * When one person is the developer and the stakeholder, their own review is the approval, so there is no line.
 */
export function approvalLines(base: AppMap, head: AppMap, files: readonly string[]): string[] {
  const { stakeholder, developer } = base.control;
  if (!stakeholder || stakeholder === developer) return [];
  const weakened = files.includes(CONTROL_FILE) ? weakenedControl(base, head) : { subjects: [], settings: false };
  const subjects = [...new Set([...stakeholderSubjects(base, files), ...weakened.subjects])].sort();
  const { changed, removed } = stakeholderDecisions(base, head);
  const name = personName(base, stakeholder);
  // Her answers are her approval: an answer by someone else to her decision does not count, whatever the head map says.
  const lines = changed
    .filter(d => d.answer && d.answer.by !== stakeholder)
    .map(d => `${d.id} ${d.title} has an answer by ${personName(base, d.answer!.by)}, but ${name} decides it. Only ${name} answers it, in AppMap.`);
  if (changed.length > 0 || (subjects.length === 0 && removed.length === 0 && !weakened.settings)) return lines;
  const what = [
    subjects.length ? `changes ${subjects.map(s => subjectTitle(base, s)).join(', ')}` : '',
    removed.length ? `removes ${removed.map(d => d.id).join(', ')}` : '',
    weakened.settings ? 'changes who decides what' : '',
  ].filter(Boolean).join(' and ');
  return [
    ...lines,
    `This pull request ${what}, which ${name} decides, but it has no decision that ${name} decides. ` +
      `Record each call in her parts as a proposal (map check gives the steps). ${name} answers it in AppMap.`,
  ];
}
