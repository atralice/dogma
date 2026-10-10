import type { AppMap } from '@appmap/core';
import { buildDecisionsView } from './glance';
import { mapStatus } from './map-status';

export interface DiffItem {
  id: string;
  title: string;
}

/** What a branch's map changes, compared with the default branch's map. Both come live from git, never from `.map/`. */
export interface MapDiff {
  features: { added: DiffItem[]; changed: DiffItem[]; deprecated: DiffItem[]; removed: DiffItem[] };
  /** Modules added, changed or removed, and the modules of features added, changed or deprecated. */
  modulesTouched: DiffItem[];
  /** Decisions the branch adds or changes that still have no answer. */
  pendingDecisions: Array<{ uid: string; id: string; title: string; assignee?: string }>;
}

/** JSON with sorted keys, so YAML key order is not a change. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));

const byId = <T>(files: Array<{ data: T }>, key: (d: T) => string) => new Map(files.map(f => [key(f.data), f.data]));

export function diffMaps(base: AppMap, head: AppMap): MapDiff {
  const features: MapDiff['features'] = { added: [], changed: [], deprecated: [], removed: [] };
  const modulesTouched = new Set<string>();
  const baseFeatures = byId(base.features, f => f.id);
  const headFeatures = byId(head.features, f => f.id);
  for (const [id, f] of headFeatures) {
    const old = baseFeatures.get(id);
    const item = { id, title: f.title };
    if (!old) features.added.push(item);
    else if (f.deprecated && !old.deprecated) features.deprecated.push(item);
    else if (canonical(f) !== canonical(old)) features.changed.push(item);
    else continue;
    for (const z of [...(f.modules ?? []), ...(old?.modules ?? [])]) modulesTouched.add(z);
  }
  for (const [id, f] of baseFeatures) if (!headFeatures.has(id)) features.removed.push({ id, title: f.title });

  const baseModules = byId(base.modules, z => z.id);
  const headModules = byId(head.modules, z => z.id);
  for (const id of new Set([...baseModules.keys(), ...headModules.keys()])) {
    if (canonical(baseModules.get(id)) !== canonical(headModules.get(id))) modulesTouched.add(id);
  }
  const moduleTitle = (id: string) => headModules.get(id)?.title ?? baseModules.get(id)?.title ?? id;

  const baseDecisions = byId(base.decisions, d => d.uid);
  const touched = new Set(head.decisions.filter(d => canonical(d.data) !== canonical(baseDecisions.get(d.data.uid))).map(d => d.data.uid));
  const pendingDecisions = buildDecisionsView(head).all
    .filter(d => d.state !== 'answered' && touched.has(d.uid))
    .map(d => ({ uid: d.uid, id: d.id, title: d.title, assignee: d.assignee?.name }));

  return {
    features,
    modulesTouched: [...modulesTouched].sort().map(id => ({ id, title: moduleTitle(id) })),
    pendingDecisions,
  };
}

/**
 * The difference only when both maps are usable. An old branch (a v3 map, or no map) cannot be compared: its page
 * shows the load error, and the branch picker to go back.
 */
export function branchDiff(base: AppMap, head: AppMap): MapDiff | undefined {
  return mapStatus(base).kind === 'ok' && mapStatus(head).kind === 'ok' ? diffMaps(base, head) : undefined;
}
