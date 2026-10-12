import type { AppMap, Decision, Feature, OptionCard, Person, Requirement, Surface, Module } from '@appmap/core';
import { featureGroupings, type FeatureGroupings } from './flows';
import type { MapViewKind } from './map-graph';
import { alwaysAsk, featureScopes, flowFeatures, flowsOf, scopeFeatures, subjectTitle, answerLabel, followUpLabel, answerOptions, assigneeFor, attribution, controlFor, controlLine, coverageFor, coverageGaps, isCovered, isGap, decisionChain, decisionState, deciderLabel, compareDecisionIds, requirementGroups, checkPrompt, setupPrompt, checkAllPrompt, index, labelsFor, person, personName, reduceMapDecisions } from '@appmap/core';

// View models for the repo pages. The map is a code index: parts are present unless `deprecated`,
// and deprecated parts are hidden. There is no work status to show.

export interface GlanceView {
  name: string;
  description?: string;
  totals: {
    surfaces: number;
    features: number;
    modules: number;
    /** Present surfaces, features and modules with a critical mark of their own. */
    critical: number;
    decisions: number;
    deprecatedHidden: number;
  };
  /** Present flows, by title: what users can do. Each lists its features in step order. */
  flows: Array<{
    id: string;
    title: string;
    what: string;
    /** The strictest mark of its steps (D-37). */
    critical: boolean;
    features: GlanceFeature[];
  }>;
  surfaces: Array<{
    id: string;
    title: string;
    what: string;
    critical: boolean;
    features: GlanceFeature[];
  }>;
  /** Present features with `internal: true`, by title: "Behind the scenes" (D-145-4). */
  internal: GlanceFeature[];
  warnings: string[];
}

interface GlanceFeature {
  id: string;
  title: string;
  what: string;
  critical: boolean;
}

/** Whether a part or module is critical, and what an agent must do before changing it. */
export interface ControlSummary {
  critical: boolean;
  line: string;
}

/** The e2e tests the map points to for a part or module. AppMap reads no test results. */
export interface E2EView {
  /** Test files: the feature's own, or those of a surface's or module's features. */
  tests: string[];
  /** "1 of 4 features have e2e tests" (their own or a flow's), or "No e2e tests". */
  line: string;
  covered: boolean;
  /** Critical, with no e2e tests. */
  gap: boolean;
}

/** Map-wide e2e coverage, and the critical parts and modules with no e2e tests. */
export interface E2ESummary {
  features: number;
  covered: number;
  gaps: Array<{ subject: string; title: string }>;
}

/** An owner: the person record from `people[]`. Unknown person ids fall back to the id as the name. */
export type OwnerView = Person;

export interface SurfaceView {
  id: string;
  title: string;
  what: string;
  reach?: string;
  /** Empty is normal: no owner yet. */
  owners: OwnerView[];
  control: ControlSummary;
  e2e: E2EView;
  features: Array<{
    id: string;
    title: string;
    what: string;
    reach?: string;
    critical: boolean;
    owners: OwnerView[];
    e2e: boolean;
  }>;
}

export interface DecisionView {
  uid: string;
  /** D-12 */
  id: string;
  title: string;
  /** The question, in full. */
  question: string;
  /** Each option, with its decision card when the decision has one, and the refusal when a person refused it. */
  options: Array<{ value: string | number; label: string; card?: OptionCard; refused?: { why: string; by: string; at: string } }>;
  state: 'answered' | 'proposed' | 'open';
  answer?: {
    value: string | number;
    label: string;
    /** "Antonio Tralice on 2026-10-03, recorded by Claude" */
    byline: string;
    why?: string;
    said?: { lang: string; text: string };
  };
  proposed?: { value: string | number; label: string; by: string; why?: string };
  /** Who must answer. */
  assignee?: { id: string; name: string };
  scope: string;
  /** "Whole app", the title of the surface, feature or module, or "Flow: …" and "Role: …". */
  scopeTitle: string;
  /** The ticket for the code change this answer needs. `state` is filled from GitHub when it can be read. */
  followUp?: { url: string; label: string; state?: 'open' | 'closed' };
}

export interface FeatureView {
  id: string;
  title: string;
  what: string;
  reach?: string;
  entry: string[];
  surfaceId: string;
  surfaceTitle: string;
  owners: OwnerView[];
  control: ControlSummary;
  e2e: E2EView;
  modules: Array<{ id: string; title: string }>;
  /** Its flows (with the step), roles and apps. */
  groupings: FeatureGroupings;
  /** The critical marks that apply, strictest first: its own, its surface's and its modules'. */
  marks: Array<{ subject: string; title: string; decides: string }>;
  /** Every decision that applies: the feature's, its modules', its surface's, its flows', its roles' and the whole app's, in that order. */
  decisions: Array<DecisionView & { level: DecisionLevel }>;
}

/** How wide a decision is, from the feature's side. */
export type DecisionLevel = 'feature' | 'module' | 'surface' | 'flow' | 'role' | 'global';
/** Levels, narrowest first, with the heading the feature page shows. */
export const DECISION_LEVELS: ReadonlyArray<{ level: DecisionLevel; title: string }> = [
  { level: 'feature', title: 'This feature' },
  { level: 'module', title: 'Its code modules' },
  { level: 'surface', title: 'Its surface' },
  { level: 'flow', title: 'Its flows' },
  { level: 'role', title: 'Its roles' },
  { level: 'global', title: 'Whole app' },
];
const levelRank = (level: DecisionLevel) => DECISION_LEVELS.findIndex(l => l.level === level);

export interface ModuleView {
  id: string;
  title: string;
  paths: string[];
  owners: OwnerView[];
  control: ControlSummary;
  e2e: E2EView;
  usedByFeatures: Array<{
    id: string;
    title: string;
    critical: boolean;
    surfaceTitle: string;
  }>;
}

export interface ControlView {
  developer?: { name: string; role?: string };
  stakeholder?: { name: string; role?: string };
  critical: Array<{
    subject: string;
    title: string;
    /** "Agos (stakeholder)", "nobody: off limits to agents". */
    decides: string;
    /** "by Agos on 2026-10-05, recorded by …". */
    attribution: string;
  }>;
  alwaysAsk: Array<{ id: string; text: string; isDefault: boolean; attribution?: string }>;
  /** The tool catalog, grouped by kind. Names only: env var names, never values. */
  toolGroups: Array<{ kind: string; label: string; tools: ToolRow[] }>;
  /** How a change produces proof: the test command, and the preview and screenshot tools. */
  proof: { tests?: string; preview?: string; screenshots?: string };
  e2e: E2ESummary;
  /** Environment requirements, grouped by kind, required first. Names only. No present or missing status: AppMap cannot see the machine. */
  requirements: { groups: Array<{ kind: string; title: string; items: RequirementRow[] }>; checkAll: string };
}

/** A requirement as the map has it, with the owner's and the tool's names, and its two prompts. */
export type RequirementRow = Requirement & { checkPrompt: string; setupPrompt: string };

export interface ToolRow {
  id: string;
  name: string;
  kind: string;
  reaches: string;
  how: string;
  mode: string;
  who: string;
  status: 'granted' | 'missing';
  env: string[];
  requires: string[];
  /** "by Antonio Tralice on 2026-10-03" */
  granted?: string;
}

const TOOL_GROUPS: Array<{ kind: string; label: string }> = [
  { kind: 'database', label: 'Databases' },
  { kind: 'environment', label: 'Environments and previews' },
  { kind: 'deploy', label: 'Deploys' },
  { kind: 'review', label: 'Review' },
  { kind: 'screenshot', label: 'Screenshots' },
  { kind: 'plugin', label: 'Plugins and MCP servers' },
  { kind: 'setup', label: 'Setup scripts' },
  { kind: 'other', label: 'Other' },
];

const byTitle = <T extends { title: string }>(a: T, b: T) => a.title.localeCompare(b.title);

export const ownerViews = (map: AppMap, ids: string[] | undefined): OwnerView[] =>
  (ids ?? []).map(id => person(map, id) ?? { id, name: id });

function controlSummary(map: AppMap, subject: string): ControlSummary {
  const control = controlFor(map, subject);
  return { critical: control.critical, line: controlLine(map, control) };
}

export function e2eView(map: AppMap, subject: string): E2EView {
  const c = coverageFor(map, subject);
  const covered = isCovered(c);
  const line = subject.startsWith('feature:')
    ? covered ? `${c.tests.length} e2e test ${c.tests.length === 1 ? 'file' : 'files'}` : 'No e2e tests'
    : c.features === 0 ? 'No e2e tests: no features use it'
    : covered ? `${c.covered} of ${c.features} ${c.features === 1 ? 'feature has' : 'features have'} e2e tests`
    : `No e2e tests: none of ${c.features} ${c.features === 1 ? 'feature has' : 'features have'} them`;
  return { tests: c.tests, line, covered, gap: isGap(map, subject) };
}

export function e2eSummary(map: AppMap): E2ESummary {
  const features = index(map).surfaces.flatMap(s => s.features);
  return {
    features: features.length,
    covered: features.filter(f => isCovered(coverageFor(map, `feature:${f.feature.id}`))).length,
    gaps: coverageGaps(map).map(subject => ({ subject, title: subjectTitle(map, subject) })),
  };
}

/** Present surfaces by id; a deprecated surface hides its features too. */
function presentSurfaces(map: AppMap): Map<string, Surface> {
  return new Map(map.surfaces.filter(s => !s.data.deprecated).map(s => [s.data.id, s.data]));
}

function presentFeature(map: AppMap, featureId: string): Feature | null {
  const feature = map.features.find(f => f.data.id === featureId)?.data;
  if (!feature || feature.deprecated || !presentSurfaces(map).has(feature.surface)) return null;
  return feature;
}

export function buildGlance(map: AppMap, warnings: string[]): GlanceView {
  // `index` already hides deprecated parts and features on deprecated surfaces.
  const idx = index(map);
  const features = idx.surfaces.flatMap(s => s.features);

  const present = new Set([
    ...idx.surfaces.map(s => `surface:${s.surface.id}`),
    ...features.map(f => `feature:${f.feature.id}`),
    ...idx.modules.map(z => `module:${z.module.id}`),
  ]);
  const critical = new Set((map.control.critical ?? []).map(m => m.subject).filter(s => present.has(s)));

  const surfaces = idx.surfaces
    .map(({ surface, critical, features }) => ({
      id: surface.id,
      title: surface.title,
      what: surface.what,
      critical,
      features: features
        .map(({ feature, critical }) => ({ id: feature.id, title: feature.title, what: feature.what, critical }))
        .sort(byTitle),
    }))
    // Most features first, then by title.
    .sort((a, b) => b.features.length - a.features.length || byTitle(a, b));

  const byId = new Map(surfaces.flatMap(s => s.features).map(f => [f.id, f]));
  const flows = flowsOf(map).map(flow => {
    const steps = flowFeatures(map, flow).flatMap(s => byId.get(s.feature.id) ?? []);
    return { id: flow.id, title: flow.title, what: flow.what, critical: steps.some(f => f.critical), features: steps };
  });
  const internal = features.filter(f => f.feature.internal === true).flatMap(f => byId.get(f.feature.id) ?? []).sort(byTitle);

  return {
    name: map.config.name,
    description: map.config.description,
    totals: {
      surfaces: idx.surfaces.length,
      features: features.length,
      modules: idx.modules.length,
      critical: critical.size,
      decisions: idx.decisionCount,
      deprecatedHidden: map.features.length - features.length,
    },
    flows,
    surfaces,
    internal,
    warnings,
  };
}

export function buildSurfaceView(map: AppMap, surfaceId: string): SurfaceView | null {
  const surface = presentSurfaces(map).get(surfaceId);
  if (!surface) return null;

  const features = map.features
    .map(f => f.data)
    .filter(f => f.surface === surfaceId && !f.deprecated)
    .map(f => ({
      id: f.id,
      title: f.title,
      what: f.what,
      reach: f.reach,
      critical: controlFor(map, `feature:${f.id}`).critical,
      owners: ownerViews(map, f.owners),
      e2e: isCovered(coverageFor(map, `feature:${f.id}`)),
    }))
    .sort(byTitle);

  return {
    id: surface.id,
    title: surface.title,
    what: surface.what,
    reach: surface.reach,
    owners: ownerViews(map, surface.owners),
    control: controlSummary(map, `surface:${surface.id}`),
    e2e: e2eView(map, `surface:${surface.id}`),
    features,
  };
}

export function decisionView(map: AppMap, d: Decision, followUpStates: Record<string, 'open' | 'closed'> = {}): DecisionView {
  const name = (id?: string) => (id === 'jev' ? 'Jev' : personName(map, id));
  const a = d.answer;
  const assignee = assigneeFor(map, d);
  return {
    uid: d.uid,
    id: d.id,
    title: d.title,
    question: d.question.instructions,
    options: answerOptions(d).map(o => {
      const card = d.options?.[String(o.value)];
      const r = d.refused?.find(x => String(x.value) === String(o.value));
      return { ...o, ...(card && { card }), ...(r && { refused: { why: r.why, by: name(r.by), at: r.at } }) };
    }),
    state: decisionState(d),
    answer: a && {
      value: a.value,
      label: answerLabel(d, a.value),
      byline: `${name(a.by)} on ${a.at}${a.recorded_by && a.recorded_by !== a.by ? `, recorded by ${name(a.recorded_by)}` : ''}`,
      why: a.why,
      said: a.said,
    },
    proposed: d.proposed && { value: d.proposed.value, label: answerLabel(d, d.proposed.value), by: name(d.proposed.by), why: d.proposed.why },
    assignee: assignee ? { id: assignee, name: name(assignee) } : undefined,
    scope: d.scope,
    scopeTitle: scopeTitle(map, d.scope),
    followUp: d.follow_up ? { url: d.follow_up, label: followUpLabel(d.follow_up), state: followUpStates[d.follow_up] } : undefined,
  };
}

/** Flows and roles cross the parts, so their scope says what it is: "Flow: Onboarding", "Role: Trainers". */
function scopeTitle(map: AppMap, scope: string): string {
  if (scope.startsWith('flow:')) return `Flow: ${subjectTitle(map, scope)}`;
  if (scope.startsWith('role:')) return `Role: ${subjectTitle(map, scope)}`;
  return subjectTitle(map, scope);
}

export interface DecisionGroup {
  key: string;
  title: string;
  /** What the group is: the whole app, a surface, a flow, a role (an audience), an app, or a code module. */
  kind: 'whole' | 'surface' | 'flow' | 'role' | 'app' | 'module';
  /** Decision uids, in order. The decisions themselves are sent once, in `all`. */
  uids: string[];
}

export interface DecisionsView {
  /** Every current decision: the head of each chain. Open and proposed ones are questions, not rules. */
  all: Array<DecisionView & { history: DecisionView[] }>;
  /** The same decisions grouped the way the Map groups features. A decision can sit in more than one flow, role or app. */
  groups: Record<MapViewKind, DecisionGroup[]>;
}

const byNumber = (a: { id: string }, b: { id: string }) => compareDecisionIds(a.id, b.id);

/** `followUpStates`: open or closed per follow-up ticket URL, read from GitHub by the caller. */
export function buildDecisionsView(map: AppMap, followUpStates: Record<string, 'open' | 'closed'> = {}): DecisionsView {
  const log = reduceMapDecisions(map);
  const all = log.current
    .map(d => ({ ...decisionView(map, d, followUpStates), history: decisionChain(log, d.uid).slice(0, -1).map(old => decisionView(map, old, followUpStates)) }))
    .sort(byNumber);

  const features = new Map(map.features.map(f => [f.data.id, f.data]));
  const surfaces = new Map(map.surfaces.map(s => [s.data.id, s.data]));
  /** The features a decision's scope covers: the feature itself, every feature of a surface, the steps of a flow, or the features a role sees. */
  const featuresOf = (scope: string): Feature[] => {
    const [kind, id] = scope.split(':', 2);
    if (kind === 'feature') return features.has(id) ? [features.get(id)!] : [];
    if (kind === 'surface') return [...features.values()].filter(f => f.surface === id);
    return kind === 'flow' || kind === 'role' ? scopeFeatures(map, scope) : [];
  };

  const group = (keyOf: (d: DecisionView) => Array<{ key: string; title: string; kind: DecisionGroup['kind'] }>) => {
    const groups = new Map<string, DecisionGroup>();
    for (const d of all) {
      for (const g of keyOf(d)) {
        if (!groups.has(g.key)) groups.set(g.key, { ...g, uids: [] });
        groups.get(g.key)!.uids.push(d.uid);
      }
    }
    const rank: Record<DecisionGroup['kind'], number> = { whole: 0, surface: 1, flow: 1, role: 1, app: 1, module: 2 };
    return [...groups.values()].sort((a, b) => rank[a.kind] - rank[b.kind] || a.title.localeCompare(b.title));
  };
  const whole = { key: 'global', title: 'Whole app', kind: 'whole' as const };
  const module = (scope: string) => ({ key: scope, title: `Code: ${subjectTitle(map, scope)}`, kind: 'module' as const });
  /** A decision about a flow or a role, in the surfaces view: its own group, like a module. */
  const crossing = (scope: string) => ({ key: scope, title: scopeTitle(map, scope), kind: scope.startsWith('flow:') ? ('flow' as const) : ('role' as const) });

  /** Groups by the flows, roles or apps of the features a decision covers. `notSet` holds decisions on features in none. */
  const byGroups = (kind: 'flow' | 'role' | 'app', of: (f: Feature) => Array<{ id: string; title: string }>, notSet: string) => (d: DecisionView) => {
    if (d.scope === 'global') return [whole];
    if (d.scope.startsWith('module:')) return [module(d.scope)];
    // A decision about a group of this view sits in that group, even when the group has no present features.
    if (d.scope.startsWith(`${kind}:`)) return [{ key: d.scope, title: subjectTitle(map, d.scope), kind }];
    const labels = new Map(featuresOf(d.scope).flatMap(of).map(l => [l.id, l.title]));
    if (labels.size === 0) return [{ key: `${kind}:not-set`, title: notSet, kind }];
    return [...labels].map(([id, title]) => ({ key: `${kind}:${id}`, title, kind }));
  };
  const flows = flowsOf(map).map(flow => ({ id: flow.id, title: flow.title, features: new Set(flowFeatures(map, flow).map(s => s.feature.id)) }));

  return {
    all,
    groups: {
      surfaces: group(d => {
        if (d.scope === 'global') return [whole];
        if (d.scope.startsWith('module:')) return [module(d.scope)];
        if (d.scope.startsWith('flow:') || d.scope.startsWith('role:')) return [crossing(d.scope)];
        const [kind, id] = d.scope.split(':', 2);
        const surfaceId = kind === 'surface' ? id : features.get(id)?.surface;
        const surface = surfaceId ? surfaces.get(surfaceId) : undefined;
        return [{ key: `surface:${surfaceId}`, title: surface?.title ?? surfaceId ?? d.scopeTitle, kind: 'surface' }];
      }),
      flows: group(byGroups('flow', f => flows.filter(x => x.features.has(f.id)), 'In no flow')),
      roles: group(byGroups('role', f => labelsFor(map, f, 'audiences'), 'Not set')),
      apps: group(byGroups('app', f => labelsFor(map, f, 'appears_in'), 'Not set')),
    },
  };
}

export function buildFeatureView(map: AppMap, featureId: string): FeatureView | null {
  const feature = presentFeature(map, featureId);
  if (!feature) return null;

  const surface = map.surfaces.find(s => s.data.id === feature.surface);
  const modules = (feature.modules ?? [])
    .map(id => map.modules.find(z => z.data.id === id)?.data)
    .filter((z): z is Module => z !== undefined)
    .map(z => ({ id: z.id, title: z.title }));

  const scopes = new Set([...featureScopes(map, feature), 'global']);
  const levelOf = (scope: string) => (scope === 'global' ? 'global' : scope.split(':', 1)[0]) as DecisionLevel;
  const decisions = reduceMapDecisions(map).current
    .filter(d => scopes.has(d.scope))
    .map(d => ({ ...decisionView(map, d), level: levelOf(d.scope) }))
    .sort((a, b) => levelRank(a.level) - levelRank(b.level) || byNumber(a, b));
  const control = controlFor(map, `feature:${feature.id}`);

  return {
    id: feature.id,
    title: feature.title,
    what: feature.what,
    reach: feature.reach,
    entry: feature.entry ?? [],
    surfaceId: feature.surface,
    surfaceTitle: surface?.data.title || feature.surface,
    owners: ownerViews(map, feature.owners),
    control: controlSummary(map, `feature:${feature.id}`),
    e2e: e2eView(map, `feature:${feature.id}`),
    modules,
    groupings: featureGroupings(map, feature),
    marks: control.marks.map(m => ({ subject: m.subject, title: subjectTitle(map, m.subject), decides: deciderLabel(map, m.decides) })),
    decisions,
  };
}

export function buildModuleView(map: AppMap, moduleId: string): ModuleView | null {
  const module = map.modules.find(z => z.data.id === moduleId)?.data;
  if (!module) return null;

  const surfaces = presentSurfaces(map);
  const usedByFeatures = map.features
    .map(f => f.data)
    .filter(f => f.modules?.includes(moduleId) && !f.deprecated && surfaces.has(f.surface))
    .map(f => ({
      id: f.id,
      title: f.title,
      critical: controlFor(map, `feature:${f.id}`).critical,
      surfaceTitle: surfaces.get(f.surface)!.title,
    }))
    .sort(byTitle);

  return {
    id: module.id,
    title: module.title,
    paths: module.paths ?? [],
    owners: ownerViews(map, module.owners),
    control: controlSummary(map, `module:${module.id}`),
    e2e: e2eView(map, `module:${module.id}`),
    usedByFeatures,
  };
}

function personView(map: AppMap, id: string | undefined) {
  if (!id) return undefined;
  const p = person(map, id);
  return { name: p?.name ?? id, role: p?.role };
}

export function buildControlView(map: AppMap): ControlView {
  const control = map.control;
  const groups = requirementGroups(map);
  return {
    developer: personView(map, control.developer),
    stakeholder: personView(map, control.stakeholder),
    critical: (control.critical ?? []).map(m => ({
      subject: m.subject,
      title: subjectTitle(map, m.subject),
      decides: deciderLabel(map, m.decides),
      attribution: attribution(map, m),
    })),
    alwaysAsk: alwaysAsk(map).map(a => ({
      id: a.id,
      text: a.text,
      isDefault: a.default === true,
      attribution: a.default ? undefined : attribution(map, a),
    })),
    toolGroups: TOOL_GROUPS.map(g => ({
      ...g,
      tools: (map.tools.tools ?? [])
        .filter(t => t.kind === g.kind)
        .map(t => ({
          id: t.id,
          name: t.name,
          kind: t.kind,
          reaches: t.reaches,
          how: t.how,
          mode: t.mode,
          who: t.who === 'agents' ? 'Agents' : 'Developer only',
          status: t.status,
          env: t.env ?? [],
          requires: t.requires ?? [],
          granted: t.status === 'granted' && t.granted_by ? attribution(map, { by: t.granted_by, at: t.granted_at }) : undefined,
        })),
    })),
    proof: (() => {
      const p = map.tools.proof ?? {};
      const name = (id?: string) => (id ? (map.tools.tools?.find(t => t.id === id)?.name ?? id) : undefined);
      return { tests: p.tests === undefined ? undefined : ([] as string[]).concat(p.tests).join(" && "), preview: name(p.preview), screenshots: name(p.screenshots) };
    })(),
    e2e: e2eSummary(map),
    requirements: {
      groups: groups.map(g => ({
        ...g,
        items: g.items.map(r => ({
          ...r,
          owner: r.owner && personName(map, r.owner),
          tool: r.tool && (map.tools.tools?.find(t => t.id === r.tool)?.name ?? r.tool),
          checkPrompt: checkPrompt(r),
          setupPrompt: setupPrompt(r),
        })),
      })),
      checkAll: checkAllPrompt(map.config.github ?? map.config.name, groups.flatMap(g => g.items)),
    },
  };
}
