import yaml from 'js-yaml';
import type { AppMap, Feature, Person, VirtualFS } from '@appmap/core';
import { controlFor, labelsFor, loadMap, person } from '@appmap/core';

// Flows and roles: two ways to group features, beside surfaces and zones (#42).
// A flow is an ordered path a user follows to a goal, across surfaces: `.map/flows/<id>.yaml`.
// A role is a kind of user of the mapped app: the `audiences` in appmap.yaml.
// The core schema does not know flows yet (D-30 asks the stakeholder), so the web app reads them here,
// and `map validate` checks them in the CLI. Files that do not parse are skipped; the CLI reports them.

export interface FlowStep {
  feature: string;
  /** A user can skip this step and still reach the goal. */
  optional?: boolean;
}

export interface Flow {
  id: string;
  title: string;
  what: string;
  /** How a user starts the flow, in plain words. */
  reach?: string;
  /** Features in the order a user meets them. */
  steps: FlowStep[];
  owners?: string[];
  deprecated?: boolean;
}

/** A map with its flows. `loadMap` from core returns none. */
export type MapWithFlows = AppMap & { flows: Flow[] };

const isFlow = (d: unknown): d is Flow =>
  !!d && typeof d === 'object' && typeof (d as Flow).id === 'string' && typeof (d as Flow).title === 'string' && Array.isArray((d as Flow).steps);

/** The flows in `<mapDir>/flows/`, in file order. Steps that are not `{feature}` mappings are dropped. */
export async function loadFlows(fs: VirtualFS, mapDir: string): Promise<Flow[]> {
  const dir = mapDir ? `${mapDir}/flows` : 'flows';
  const files = (await fs.readDir(dir)).filter(f => /\.ya?ml$/.test(f)).sort();
  const flows = await Promise.all(
    files.map(async f => {
      try {
        const data = yaml.load((await fs.readFile(`${dir}/${f}`)) ?? '', { schema: yaml.JSON_SCHEMA });
        if (!isFlow(data)) return null;
        return { ...data, steps: data.steps.filter(s => s && typeof s.feature === 'string') };
      } catch {
        return null;
      }
    })
  );
  return flows.filter((f): f is Flow => f !== null);
}

/** `loadMap` plus the flows. */
export async function loadMapWithFlows(fs: VirtualFS, mapDir: string): Promise<MapWithFlows> {
  const [map, flows] = await Promise.all([loadMap(fs, mapDir), loadFlows(fs, mapDir)]);
  return { ...map, flows };
}

/** Present flows of a map, by title. A map loaded without flows has none. */
export function flowsOf(map: AppMap): Flow[] {
  return ((map as Partial<MapWithFlows>).flows ?? []).filter(f => !f.deprecated).sort((a, b) => a.title.localeCompare(b.title));
}

// A loaded map does not change, and the Map page asks for every feature's flows in every view.
// Results are kept per map object, so they go away with the map.
const presentCache = new WeakMap<AppMap, Map<string, Feature>>();
const stepsCache = new WeakMap<AppMap, Map<Flow, FlowFeature[]>>();

type FlowFeature = { feature: Feature; optional: boolean };

/** Present features by id: not deprecated, on a present surface. */
function presentFeatures(map: AppMap): Map<string, Feature> {
  let present = presentCache.get(map);
  if (!present) {
    const surfaces = new Set(map.surfaces.filter(s => !s.data.deprecated).map(s => s.data.id));
    present = new Map(map.features.map(f => f.data).filter(f => !f.deprecated && surfaces.has(f.surface)).map(f => [f.id, f]));
    presentCache.set(map, present);
  }
  return present;
}

/** A flow's present features, in step order. A feature that is not present is not a step. */
export function flowFeatures(map: AppMap, flow: Flow): FlowFeature[] {
  let byFlow = stepsCache.get(map);
  if (!byFlow) stepsCache.set(map, (byFlow = new Map()));
  let steps = byFlow.get(flow);
  if (!steps) {
    const present = presentFeatures(map);
    steps = flow.steps.flatMap(s => (present.has(s.feature) ? [{ feature: present.get(s.feature)!, optional: s.optional === true }] : []));
    byFlow.set(flow, steps);
  }
  return steps;
}

/** Where a feature sits in each grouping: its flows (with the step), roles and apps. */
export interface FeatureGroupings {
  flows: Array<{ id: string; title: string; step: number; steps: number; optional: boolean }>;
  roles: Array<{ id: string; title: string }>;
  apps: Array<{ id: string; title: string }>;
}

export function featureGroupings(map: AppMap, feature: Feature): FeatureGroupings {
  const flows = flowsOf(map).flatMap(flow => {
    const steps = flowFeatures(map, flow);
    const i = steps.findIndex(s => s.feature.id === feature.id);
    return i === -1 ? [] : [{ id: flow.id, title: flow.title, step: i + 1, steps: steps.length, optional: steps[i].optional }];
  });
  return { flows, roles: labelsFor(map, feature, 'audiences'), apps: labelsFor(map, feature, 'appears_in') };
}

/** A feature as a row on a flow or role page. */
export interface GroupFeature {
  id: string;
  title: string;
  what: string;
  critical: boolean;
  surfaceId: string;
  surfaceTitle: string;
  zones: Array<{ id: string; title: string }>;
}

function groupFeature(map: AppMap, f: Feature, zoneTitles: Map<string, string>): GroupFeature {
  return {
    id: f.id,
    title: f.title,
    what: f.what,
    critical: controlFor(map, `feature:${f.id}`).critical,
    surfaceId: f.surface,
    surfaceTitle: map.surfaces.find(s => s.data.id === f.surface)?.data.title ?? f.surface,
    zones: (f.zones ?? []).flatMap(id => (zoneTitles.has(id) ? [{ id, title: zoneTitles.get(id)! }] : [])),
  };
}

const zoneTitles = (map: AppMap) => new Map(map.zones.map(z => [z.data.id, z.data.title]));

const unique = <T extends { id: string }>(items: T[]): T[] => [...new Map(items.map(i => [i.id, i])).values()];

/** "2 of 5 features are critical." The line that tells how risky a change in this group is. */
function riskLine(features: GroupFeature[]): string {
  const critical = features.filter(f => f.critical).length;
  if (features.length === 0) return 'No features yet.';
  if (critical === 0) return 'No feature here is critical.';
  return `${critical} of ${features.length} ${features.length === 1 ? 'feature is' : 'features are'} critical.`;
}

export interface FlowView {
  id: string;
  title: string;
  what: string;
  reach?: string;
  owners: Person[];
  steps: Array<GroupFeature & { step: number; optional: boolean }>;
  /** The surfaces and zones the flow crosses, and the roles who use its features. */
  surfaces: Array<{ id: string; title: string }>;
  zones: Array<{ id: string; title: string }>;
  roles: Array<{ id: string; title: string }>;
  risk: string;
}

export function buildFlowView(map: AppMap, flowId: string): FlowView | null {
  const flow = flowsOf(map).find(f => f.id === flowId);
  if (!flow) return null;
  const titles = zoneTitles(map);
  const steps = flowFeatures(map, flow).map((s, i) => ({ ...groupFeature(map, s.feature, titles), step: i + 1, optional: s.optional }));
  return {
    id: flow.id,
    title: flow.title,
    what: flow.what,
    reach: flow.reach,
    owners: (flow.owners ?? []).map(id => person(map, id) ?? { id, name: id }),
    steps,
    surfaces: unique(steps.map(s => ({ id: s.surfaceId, title: s.surfaceTitle }))),
    zones: unique(steps.flatMap(s => s.zones)),
    roles: unique(flowFeatures(map, flow).flatMap(s => labelsFor(map, s.feature, 'audiences'))),
    risk: riskLine(steps),
  };
}

export interface RoleView {
  id: string;
  title: string;
  features: GroupFeature[];
  flows: Array<{ id: string; title: string }>;
  risk: string;
}

/** A role (an audience in appmap.yaml) and the features its users see. */
export function buildRoleView(map: AppMap, roleId: string): RoleView | null {
  const role = (map.config.audiences ?? []).find(a => a.id === roleId);
  if (!role) return null;
  const members = [...presentFeatures(map).values()]
    .filter(f => labelsFor(map, f, 'audiences').some(l => l.id === roleId))
    .sort((a, b) => a.title.localeCompare(b.title));
  const ids = new Set(members.map(f => f.id));
  const titles = zoneTitles(map);
  const features = members.map(f => groupFeature(map, f, titles));
  return {
    id: role.id,
    title: role.title,
    features,
    flows: flowsOf(map).filter(f => flowFeatures(map, f).some(s => ids.has(s.feature.id))).map(f => ({ id: f.id, title: f.title })),
    risk: riskLine(features),
  };
}
