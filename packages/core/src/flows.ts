import type { AppMap, Feature, Flow } from './types.js';
import { labelsFor } from './control.js';
import { presentFeatures } from './coverage.js';

// Flows and roles group features, beside surfaces and modules (D-30).
// A flow is an ordered path a user follows to a goal, across surfaces: `.map/flows/<id>.yaml`.
// A role is a kind of user of the mapped app: an audience in appmap.yaml.

/** Present flows (not deprecated), by title. */
export function flowsOf(map: AppMap): Flow[] {
  return map.flows.map(f => f.data).filter(f => !f.deprecated && typeof f.title === 'string').sort((a, b) => a.title.localeCompare(b.title));
}

// A loaded map does not change, and the views ask for every feature's flows. Keep the present features per map object.
const presentCache = new WeakMap<AppMap, Map<string, Feature>>();

function presentById(map: AppMap): Map<string, Feature> {
  let present = presentCache.get(map);
  if (!present) {
    present = new Map(presentFeatures(map).map(f => [f.id, f]));
    presentCache.set(map, present);
  }
  return present;
}

/**
 * A flow's present features, in step order. A feature that is not present is not a step, and a feature listed twice
 * is a step once, at its first place (`map validate` warns about the second). Malformed steps are skipped.
 */
export function flowFeatures(map: AppMap, flow: Flow): Array<{ feature: Feature; optional: boolean }> {
  const present = presentById(map);
  const seen = new Set<string>();
  const steps = Array.isArray(flow.steps) ? flow.steps : [];
  return steps.flatMap(s => {
    const id = s && typeof s === 'object' ? s.feature : undefined;
    if (typeof id !== 'string' || !present.has(id) || seen.has(id)) return [];
    seen.add(id);
    return [{ feature: present.get(id)!, optional: s.optional === true }];
  });
}

/** The present flows a feature is a step of, with its place: "step 2 of 6". */
export function featureFlows(map: AppMap, featureId: string): Array<{ id: string; title: string; step: number; steps: number; optional: boolean }> {
  return flowsOf(map).flatMap(flow => {
    const steps = flowFeatures(map, flow);
    const i = steps.findIndex(s => s.feature.id === featureId);
    return i === -1 ? [] : [{ id: flow.id, title: flow.title, step: i + 1, steps: steps.length, optional: steps[i].optional }];
  });
}

/** Present features a role (an audience id) sees, by title. */
export function roleFeatures(map: AppMap, roleId: string): Feature[] {
  return [...presentById(map).values()]
    .filter(f => labelsFor(map, f, 'audiences').some(l => l.id === roleId))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** The features a `flow:x` scope (its present steps) or a `role:x` scope (the features the role sees) covers. Other scopes cover none. */
export function scopeFeatures(map: AppMap, scope: string): Feature[] {
  const [kind, id] = scope.split(':', 2);
  if (kind === 'flow') {
    const flow = map.flows.find(f => f.data.id === id)?.data;
    return flow ? flowFeatures(map, flow).map(s => s.feature) : [];
  }
  if (kind === 'role') return roleFeatures(map, id);
  return [];
}

/** The decision scopes that apply to a feature: its own, its surface's, its modules', its flows' and its roles' (D-38). */
export function featureScopes(map: AppMap, feature: Feature): Set<string> {
  return new Set([
    `feature:${feature.id}`,
    `surface:${feature.surface}`,
    ...(feature.modules ?? []).map(z => `module:${z}`),
    ...featureFlows(map, feature.id).map(f => `flow:${f.id}`),
    ...labelsFor(map, feature, 'audiences').map(l => `role:${l.id}`),
  ]);
}

/** The title of `surface:x`, `feature:x`, `module:x`, `flow:x` or `role:x`; the id when it is unknown. */
export function subjectTitle(map: AppMap, subject: string): string {
  if (subject === 'global') return 'Whole app';
  const [kind, id] = subject.split(':', 2);
  if (kind === 'role') return map.config.audiences?.find(a => a.id === id)?.title ?? id;
  const items = kind === 'feature' ? map.features : kind === 'surface' ? map.surfaces : kind === 'module' ? map.modules : kind === 'flow' ? map.flows : [];
  return items.find(i => i.data.id === id)?.data.title ?? id ?? subject;
}
