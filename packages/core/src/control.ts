import type { AlwaysAskItem, AppMap, AppNode, CriticalMark, Decider, Decision, Feature, Flow, Label, Person, Surface, Module } from './types.js';
import { entryHas, moduleHas } from './paths.js';
import { featureScopes, flowFeatures, flowsOf } from './flows.js';
import { compareDecisionIds, reduceMapDecisions } from './decisions.js';
import { IMPORTANT_TICKET_TEXT } from './prompts.js';

/** Always on. The stakeholder can add items but can't remove these. */
export const DEFAULT_ALWAYS_ASK: readonly AlwaysAskItem[] = [
  { id: 'contradicts-decision', text: 'The change contradicts a recorded decision.', default: true },
  { id: 'money', text: 'The change touches money: prices, payments, fees, billing or payouts.', default: true },
  { id: 'user-data', text: 'The change deletes user data, or shows user data to people who could not see it before.', default: true },
];

export function alwaysAsk(map: AppMap): AlwaysAskItem[] {
  return [...DEFAULT_ALWAYS_ASK, ...(map.control.always_ask ?? [])];
}

export function person(map: AppMap, id: string | undefined): Person | undefined {
  return id ? map.config.people?.find(p => p.id === id) : undefined;
}

/**
 * The apps a feature appears in, or the audiences who see it: its own list, else its surface's.
 * Unknown ids are dropped; `validate` reports them.
 */
export function labelsFor(map: AppMap, feature: Feature, key: 'appears_in' | 'audiences'): Label[] {
  const surface = map.surfaces.find(s => s.data.id === feature.surface)?.data;
  const ids = feature[key] ?? surface?.[key] ?? [];
  const labels = (key === 'appears_in' ? map.config.apps : map.config.audiences) ?? [];
  return ids.map(id => labels.find(l => l.id === id)).filter((l): l is Label => l !== undefined);
}

/** The person whose `github` login matches, ignoring case. */
export function personByGithub(map: AppMap, login: string | undefined): Person | undefined {
  return login ? map.config.people?.find(p => p.github?.toLowerCase() === login.toLowerCase()) : undefined;
}

/** "Agos" for a known person id, the id itself otherwise. */
export function personName(map: AppMap, id: string | undefined): string {
  return person(map, id)?.name ?? id ?? 'nobody';
}

/** "Agos (stakeholder)", "Antonio Tralice (developer)" or "nobody: off limits". */
export function deciderLabel(map: AppMap, decides: Decider): string {
  if (decides === 'off-limits') return 'nobody: off limits to agents';
  const id = decides === 'stakeholder' ? map.control.stakeholder : map.control.developer;
  return id ? `${personName(map, id)} (${decides})` : `the ${decides}`;
}

/** "marked by Agos on 2026-10-05, recorded by Antonio Tralice" */
export function attribution(map: AppMap, a: { by?: string; recorded_by?: string; at?: string }): string {
  let s = `by ${personName(map, a.by)}${a.at ? ` on ${a.at}` : ''}`;
  if (a.recorded_by && a.recorded_by !== a.by) s += `, recorded by ${personName(map, a.recorded_by)}`;
  return s;
}

const RANK: Record<Decider, number> = { developer: 0, stakeholder: 1, 'off-limits': 2 };

export interface EffectiveControl {
  critical: boolean;
  /** The strictest call among the marks that apply. `developer` when nothing is critical. */
  decides: Decider;
  /** The marks that apply, strictest first. */
  marks: CriticalMark[];
}

export function strictest(marks: readonly CriticalMark[]): EffectiveControl {
  const sorted = [...marks].sort((a, b) => RANK[b.decides] - RANK[a.decides]);
  return { critical: sorted.length > 0, decides: sorted[0]?.decides ?? 'developer', marks: sorted };
}

const marksFor = (map: AppMap, subjects: ReadonlySet<string>) =>
  (map.control.critical ?? []).filter(m => subjects.has(m.subject));

/** The feature, its surface and its modules: the subjects whose marks apply to a feature. */
function featureSubjects(feature: Feature): string[] {
  return [`feature:${feature.id}`, `surface:${feature.surface}`, ...(feature.modules ?? []).map(z => `module:${z}`)];
}

/**
 * Control for a part, module or flow. A feature inherits marks from its surface and its modules.
 * A flow has no marks of its own: it inherits the marks of its present steps, so a flow that crosses a critical
 * feature is critical. Roles and unknown subjects read as not critical.
 */
export function controlFor(map: AppMap, subject: string): EffectiveControl {
  const subjects = new Set([subject]);
  const [kind, id] = subject.split(':', 2);
  if (kind === 'feature') {
    const feature = map.features.find(f => f.data.id === id)?.data;
    if (feature) for (const s of featureSubjects(feature)) subjects.add(s);
  }
  if (kind === 'flow') {
    const flow = map.flows.find(f => f.data.id === id)?.data;
    if (flow) for (const { feature } of flowFeatures(map, flow)) for (const s of featureSubjects(feature)) subjects.add(s);
  }
  return strictest(marksFor(map, subjects));
}

export type Verdict = 'go' | 'ask' | 'refuse';

/** The work prompt of an important ticket says this, then the ticket ("#43"). The Tickets page writes it. */

/** How an agent records a call that a person owns: a decision with `proposed` and no `answer`. */
export const PROPOSAL_STEPS =
  'Record the call as a proposal: add .map/decisions/<uid>.yaml, where <uid> is a new UUID. ' +
  'Give it uid, id (on a ticket: D-<ticket>-<n>, for example D-43-1 for issue 43, with raised_in: <ticket URL>; with no ticket: the next free D-number), title, question (type, instructions, and criteria with every option, also the ones that you did not choose), and scope (the part or module). ' +
  'Add proposed: { value, by: <your agent id from people>, at: <YYYY-MM-DD>, why }: your recommendation and its reason. ' +
  'Add a decision card in options: for each option, <option>: { gain, cost, when (when to pick it), example (in this app, in plain words), reverse: { cost: easy | some-work | hard, why } }. ' +
  'The card explains the options; it is never the reason for a behavior. Do not propose an option that is in refused. ' +
  'Do not add an answer: only the person who decides gives it. Then run `map validate`.';

/**
 * What an agent does on ASK (spec 5b). It does not stop: it makes its best call, continues, and records the call.
 * The person who decides answers each proposal before the merge. Only an important ticket stops the agent.
 */
export const ASK_STEPS =
  `Do not stop. Make your best call, continue, and record each call that you make in this area. ${PROPOSAL_STEPS} ` +
  'A call that an answered decision already makes needs no proposal. ' +
  `Exception: on an important ticket, stop and ask the developer before the change. Your work prompt then says "${IMPORTANT_TICKET_TEXT} #<ticket>".`;

/** What an agent does with the decisions that a check shows (D-52), and the pointer it leaves in the code (D-51). */
export const DECISION_RULE =
  'An answered decision is a rule: do not change the behavior that it sets. To change it, record a new question with `supersedes: <old uid>`. ' +
  'When your code follows a decision, add a one-line comment there with its id and its rule, for example `// A step names a node (D-42)`.';

export interface FileCheck {
  file: string;
  modules: Module[];
  features: Feature[];
  surfaces: Surface[];
  /** Present flows that have one of `features` as a step. They give context; they add no marks. */
  flows: Flow[];
  /** Nodes of the app map whose `entry` holds the file. They give context; a node has no marks of its own. */
  nodes: AppNode[];
  control: EffectiveControl;
}

export interface CheckResult {
  /** `refuse`: an off-limits area. `ask`: the stakeholder decides; record each call as a proposal (`ASK_STEPS`). `go`: the developer decides. */
  verdict: Verdict;
  files: FileCheck[];
  /** Files no module or entry points to. */
  unmapped: string[];
  alwaysAsk: AlwaysAskItem[];
  /** Answered decisions whose scope is a module, feature, surface, flow or role of the files (D-52). */
  decisions: Decision[];
  /** How many answered decisions have the scope global. The check names only the count (D-168-1). */
  globalDecisions: number;
}

/**
 * What an agent must do before changing `files`. Module marks apply to files in the module.
 * Feature and surface marks apply to files under their `entry`, and a surface's marks also apply to its features' entries.
 */
export function checkFiles(map: AppMap, files: readonly string[]): CheckResult {
  const modules = map.modules.map(z => z.data);
  const features = map.features.map(f => f.data);
  const surfaces = map.surfaces.map(s => s.data);
  const flows = flowsOf(map);

  const checks = files.map((file): FileCheck => {
    const inModules = modules.filter(z => moduleHas(z, file));
    const inFeatures = features.filter(f => entryHas(f, file));
    const surfaceIds = new Set([...surfaces.filter(s => entryHas(s, file)).map(s => s.id), ...inFeatures.map(f => f.surface)]);
    const inSurfaces = surfaces.filter(s => surfaceIds.has(s.id));
    const subjects = new Set([
      ...inModules.map(z => `module:${z.id}`),
      ...inFeatures.map(f => `feature:${f.id}`),
      ...inSurfaces.map(s => `surface:${s.id}`),
    ]);
    const featureIds = new Set(inFeatures.map(f => f.id));
    const inFlows = flows.filter(flow => flowFeatures(map, flow).some(s => featureIds.has(s.feature.id)));
    const inNodes = (map.nodes ?? []).map(n => n.data).filter(n => entryHas(n, file));
    return { file, modules: inModules, features: inFeatures, surfaces: inSurfaces, flows: inFlows, nodes: inNodes, control: strictest(marksFor(map, subjects)) };
  });

  const worst = strictest(checks.flatMap(c => c.control.marks)).decides;
  const verdict: Verdict = worst === 'off-limits' ? 'refuse' : worst === 'stakeholder' ? 'ask' : 'go';
  const unmapped = checks.filter(c => c.modules.length === 0 && c.features.length === 0 && c.surfaces.length === 0 && c.nodes.length === 0).map(c => c.file);
  // A feature brings its surface, modules, flows and roles, as in its pack (D-38). A module brings the features that use it.
  const scopes = new Set(
    checks.flatMap(c => [
      ...c.modules.map(z => `module:${z.id}`),
      ...c.modules.flatMap(z => features.filter(f => f.modules?.includes(z.id)).map(f => `feature:${f.id}`)),
      ...c.surfaces.map(s => `surface:${s.id}`),
      ...c.flows.map(f => `flow:${f.id}`),
      ...c.features.flatMap(f => [...featureScopes(map, f)]),
    ])
  );
  const log = reduceMapDecisions(map);
  // While a question that replaces an answer waits, the old answer is still the rule.
  const inForce = (d: Decision): Decision | undefined => {
    const seen = new Set<string>();
    let x: Decision | undefined = d;
    while (x && !x.answer && x.supersedes && !seen.has(x.uid)) {
      seen.add(x.uid);
      x = log.byUid.get(x.supersedes);
    }
    return x?.answer ? x : undefined;
  };
  const answered = log.current.map(inForce).filter((d): d is Decision => d !== undefined);
  const decisions = answered.filter(d => scopes.has(d.scope)).sort((a, b) => compareDecisionIds(a.id, b.id));
  const globalDecisions = answered.filter(d => d.scope === 'global').length;
  return { verdict, files: checks, unmapped, alwaysAsk: alwaysAsk(map), decisions, globalDecisions };
}
