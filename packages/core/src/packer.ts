import type { AlwaysAskItem, AppMap, Decision, Feature, Flow, Person, Surface, Tool, Zone } from './types.js';
import { SCHEMA_VERSION } from './types.js';
import { alwaysAsk, controlFor, labelsFor, person, type EffectiveControl } from './control.js';
import { featureFlows, flowFeatures, flowsOf } from './flows.js';
import { reduceMapDecisions } from './decisions.js';
import { coverageFor, coverageGaps, presentFeatures, type Coverage } from './coverage.js';

/** One proof step: what to run or use, or why it can't be produced. */
export type ProofStep = { how: string } | { missing: string };

export interface ProofPlan {
  tests: ProofStep;
  preview: ProofStep;
  screenshots: ProofStep;
}

interface PackBase {
  schema_version: number;
  control: EffectiveControl;
  alwaysAsk: AlwaysAskItem[];
  tools: Tool[];
  proof: ProofPlan;
  decisions: Decision[];
  /** E2E tests the map points to for this part or zone. */
  coverage: Coverage;
}

export interface FeaturePack extends PackBase {
  type: 'feature';
  feature: Feature;
  surface: Surface | undefined;
  zones: Zone[];
  /** The present flows the feature is a step of, with its place. */
  flows: Array<{ id: string; title: string; step: number; steps: number; optional: boolean }>;
  owners: Person[];
}

export interface FlowPack extends PackBase {
  type: 'flow';
  flow: Flow;
  /** Present features in step order. A flow is critical when one of its steps is. */
  steps: Array<{ feature: Feature; optional: boolean; critical: boolean }>;
  owners: Person[];
}

export interface SurfacePack extends PackBase {
  type: 'surface';
  surface: Surface;
  features: Feature[];
  owners: Person[];
}

export interface ZonePack extends PackBase {
  type: 'zone';
  zone: Zone;
  features: Feature[];
  owners: Person[];
}

export type Pack = FeaturePack | SurfacePack | ZonePack | FlowPack;

export interface MapIndex {
  type: 'index';
  schema_version: number;
  name: string;
  description?: string;
  surfaces: Array<{ surface: Surface; critical: boolean; features: Array<{ feature: Feature; critical: boolean; viaZones: string[] }> }>;
  zones: Array<{ zone: Zone; critical: boolean }>;
  /** Present flows, by title, with their present steps. */
  flows: Array<{ flow: Flow; critical: boolean; steps: string[] }>;
  alwaysAsk: AlwaysAskItem[];
  missingTools: Tool[];
  decisionCount: number;
  /** Present features, how many list e2e tests, and critical subjects with no e2e tests. */
  coverage: { features: number; covered: number; gaps: string[] };
}

export function proofPlan(map: AppMap): ProofPlan {
  const cfg = map.tools.proof ?? {};
  const tool = (id: string | undefined, what: string): ProofStep => {
    if (!id) return { missing: `no ${what} tool in the catalog` };
    const t = map.tools.tools?.find(t => t.id === id);
    if (!t) return { missing: `${what} tool "${id}" is not in the catalog` };
    if (t.status !== 'granted') return { missing: `${t.name} is missing (not granted yet)` };
    if (t.who !== 'agents') return { missing: `${t.name} is for the developer only` };
    return { how: `${t.name}: ${t.how}` };
  };
  return {
    tests: cfg.tests?.length ? { how: ([] as string[]).concat(cfg.tests).join(' && ') } : { missing: 'no test command in tools.yaml' },
    preview: tool(cfg.preview, 'preview'),
    screenshots: tool(cfg.screenshots, 'screenshot'),
  };
}

/** Decisions whose scope is global or one of `subjects`. */
/** Current decisions (the head of each chain) whose scope is global or one of `subjects`. */
function decisionsFor(map: AppMap, subjects: ReadonlySet<string>): Decision[] {
  return reduceMapDecisions(map).current.filter(d => d.scope === 'global' || subjects.has(d.scope));
}

const people = (map: AppMap, ids: readonly string[] | undefined) =>
  (ids ?? []).map(id => person(map, id) ?? { id, name: id });

function base(map: AppMap, subject: string, related: ReadonlySet<string>): PackBase {
  return {
    schema_version: map.config.schema_version,
    control: controlFor(map, subject),
    alwaysAsk: alwaysAsk(map),
    tools: map.tools.tools ?? [],
    proof: proofPlan(map),
    decisions: decisionsFor(map, related),
    coverage: coverageFor(map, subject),
  };
}

/** `feature:x`, `surface:x`, `zone:x`, `flow:x`, or a bare id resolved as feature, then surface, then zone, then flow. */
export function resolveSubject(map: AppMap, input: string): string | null {
  const has = (kind: string, id: string) =>
    (kind === 'feature' ? map.features : kind === 'surface' ? map.surfaces : kind === 'zone' ? map.zones : kind === 'flow' ? map.flows : []).some(
      i => i.data.id === id
    );
  const i = input.indexOf(':');
  if (i !== -1) return has(input.slice(0, i), input.slice(i + 1)) ? input : null;
  const kind = ['feature', 'surface', 'zone', 'flow'].find(k => has(k, input));
  return kind ? `${kind}:${input}` : null;
}

export function pack(map: AppMap, target: string): Pack {
  const fatal = map.errors.filter(e => e.fatal);
  if (fatal.length > 0) throw new Error(`Failed to load the map: ${fatal.map(e => `${e.file}: ${e.error}`).join(', ')}`);
  if (map.config.schema_version !== SCHEMA_VERSION) {
    throw new Error(`Unsupported schema version ${map.config.schema_version}. Expected ${SCHEMA_VERSION}.`);
  }

  const subject = resolveSubject(map, target);
  if (!subject) throw new Error(`Not found: ${target}. Run \`map pack\` with no target to list parts and zones.`);
  const [kind, id] = subject.split(':', 2);

  if (kind === 'feature') {
    const feature = map.features.find(f => f.data.id === id)!.data;
    const flows = featureFlows(map, id);
    // Decisions on its flows and on the roles who see it apply to the feature too.
    const related = new Set([
      subject,
      `surface:${feature.surface}`,
      ...(feature.zones ?? []).map(z => `zone:${z}`),
      ...flows.map(f => `flow:${f.id}`),
      ...labelsFor(map, feature, 'audiences').map(l => `role:${l.id}`),
    ]);
    return {
      type: 'feature',
      ...base(map, subject, related),
      feature,
      surface: map.surfaces.find(s => s.data.id === feature.surface)?.data,
      zones: map.zones.map(z => z.data).filter(z => feature.zones?.includes(z.id)),
      flows,
      owners: people(map, feature.owners),
    };
  }
  if (kind === 'flow') {
    const flow = map.flows.find(f => f.data.id === id)!.data;
    const steps = flowFeatures(map, flow).map(s => ({ ...s, critical: controlFor(map, `feature:${s.feature.id}`).critical }));
    const related = new Set([subject, ...steps.map(s => `feature:${s.feature.id}`)]);
    return { type: 'flow', ...base(map, subject, related), flow, steps, owners: people(map, flow.owners) };
  }
  if (kind === 'surface') {
    const surface = map.surfaces.find(s => s.data.id === id)!.data;
    const features = map.features.map(f => f.data).filter(f => f.surface === id && !f.deprecated);
    const related = new Set([subject, ...features.map(f => `feature:${f.id}`)]);
    return { type: 'surface', ...base(map, subject, related), surface, features, owners: people(map, surface.owners) };
  }
  const zone = map.zones.find(z => z.data.id === id)!.data;
  const features = map.features.map(f => f.data).filter(f => f.zones?.includes(id) && !f.deprecated);
  const related = new Set([subject, ...features.map(f => `feature:${f.id}`)]);
  return { type: 'zone', ...base(map, subject, related), zone, features, owners: people(map, zone.owners) };
}

/** Every present part and zone, one line each, so an agent can find the right part from product words. */
export function index(map: AppMap): MapIndex {
  const critical = (subject: string) => controlFor(map, subject).critical;
  const features = map.features.map(f => f.data).filter(f => !f.deprecated);
  // Coverage counts only what the views show: not features on a deprecated surface.
  const shown = presentFeatures(map);
  return {
    type: 'index',
    schema_version: map.config.schema_version,
    name: map.config.name,
    description: map.config.description,
    surfaces: map.surfaces
      .map(s => s.data)
      .filter(s => !s.deprecated)
      .map(surface => ({
        surface,
        critical: critical(`surface:${surface.id}`),
        features: features.filter(f => f.surface === surface.id).map(feature => {
          const marks = controlFor(map, `feature:${feature.id}`).marks;
          // Critical only through shared zones: say which, so "kept" and "touches a kept zone" read differently.
          const viaZones = marks.length && marks.every(m => m.subject.startsWith('zone:')) ? marks.map(m => m.subject.slice(5)) : [];
          return { feature, critical: marks.length > 0, viaZones };
        }),
      })),
    zones: map.zones.map(z => ({ zone: z.data, critical: critical(`zone:${z.data.id}`) })),
    flows: flowsOf(map).map(flow => ({ flow, critical: critical(`flow:${flow.id}`), steps: flowFeatures(map, flow).map(s => s.feature.id) })),
    alwaysAsk: alwaysAsk(map),
    missingTools: (map.tools.tools ?? []).filter(t => t.status !== 'granted'),
    decisionCount: reduceMapDecisions(map).current.length,
    coverage: { features: shown.length, covered: shown.filter(f => coverageFor(map, `feature:${f.id}`).covered).length, gaps: coverageGaps(map) },
  };
}
