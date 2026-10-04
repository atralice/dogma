import type { AppMap, Feature, Person } from '@appmap/core';
import { controlFor, featureFlows, flowFeatures, flowsOf, labelsFor, person, roleFeatures } from '@appmap/core';

// Flow and role pages, and where a feature sits in each grouping (#42).
// A flow is an ordered path a user follows to a goal, across surfaces: `.map/flows/<id>.yaml`.
// A role is a kind of user of the mapped app: the `audiences` in appmap.yaml.
// Core loads and checks flows (D-30); this file only builds the views.

/** Where a feature sits in each grouping: its flows (with the step), roles and apps. */
export interface FeatureGroupings {
  flows: Array<{ id: string; title: string; step: number; steps: number; optional: boolean }>;
  roles: Array<{ id: string; title: string }>;
  apps: Array<{ id: string; title: string }>;
}

export function featureGroupings(map: AppMap, feature: Feature): FeatureGroupings {
  return { flows: featureFlows(map, feature.id), roles: labelsFor(map, feature, 'audiences'), apps: labelsFor(map, feature, 'appears_in') };
}

/** The decision scopes that apply to a feature: its own, its surface's, its zones', its flows' and its roles'. */
export function featureScopes(map: AppMap, feature: Feature): Set<string> {
  return new Set([
    `feature:${feature.id}`,
    `surface:${feature.surface}`,
    ...(feature.zones ?? []).map(z => `zone:${z}`),
    ...featureFlows(map, feature.id).map(f => `flow:${f.id}`),
    ...labelsFor(map, feature, 'audiences').map(l => `role:${l.id}`),
  ]);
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
  const members = roleFeatures(map, roleId);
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
