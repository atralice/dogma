import type { AppMap, Decider, Feature, Surface, Zone } from '@appmap/core';
import { attribution, controlFor, controlLine, deciderLabel, personName } from '@appmap/core';
import { decisionView, type DecisionView } from './glance';

// View model for the Map page: three lanes (surfaces → features → zones) laid out on a canvas,
// with what the side panel shows for each node. Deprecated parts are hidden, as everywhere else.

export type NodeKind = 'surface' | 'feature' | 'zone';

export interface Point {
  x: number;
  y: number;
}

export interface NodeDetail {
  what?: string;
  reach?: string;
  /** Feature and surface code entry points. */
  entry: string[];
  /** Zone globs. */
  paths: string[];
  /** Owner names. Empty is normal: no owner yet. */
  owners: string[];
  control: {
    critical: boolean;
    line: string;
    /** The marks that apply, strictest first, including inherited ones. */
    marks: Array<{ subject: string; title: string; decides: string; attribution: string }>;
  };
  decisions: DecisionView[];
  /** Path under `/r/<owner>/<repo>` of the node's own page. */
  href: string;
  /** The node's own critical mark, not an inherited one. Null when it has none. */
  ownMark: Decider | null;
  /** Features: their surface id. */
  surfaceId?: string;
}

export interface GraphNode {
  /** `surface:<id>`, `feature:<id>` or `zone:<id>`. */
  key: string;
  kind: NodeKind;
  id: string;
  title: string;
  /** Zones: their first glob. */
  meta?: string;
  critical: boolean;
  x: number;
  y: number;
  width: number;
  detail: NodeDetail;
}

export interface GraphEdge {
  from: string;
  to: string;
  a: Point;
  b: Point;
}

export interface MapGraph {
  width: number;
  height: number;
  lanes: Array<{ x: number; label: string }>;
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Present surfaces, for moving a feature. */
  surfaceOptions: Array<{ id: string; title: string }>;
  /** For the panel when nothing is selected. */
  summary: {
    surfaces: number;
    features: number;
    zones: number;
    critical: Array<{ key: string; title: string; decides: string }>;
    globalDecisions: DecisionView[];
  };
}

/** Node height the layout assumes (two text lines with padding). Rows are `PITCH` apart. */
export const NODE_HEIGHT = 52;
const PITCH = 66;
const PAD = 16;
const TOP = 40;
const COLUMNS = {
  surface: { x: PAD, width: 196 },
  feature: { x: PAD + 196 + 72, width: 236 },
  zone: { x: PAD + 196 + 72 + 236 + 72, width: 196 },
};

const byTitle = <T extends { title: string }>(a: T, b: T) => a.title.localeCompare(b.title);
const ROUTES: Record<NodeKind, string> = { surface: 's', feature: 'f', zone: 'z' };

function subjectTitle(map: AppMap, subject: string): string {
  const [kind, id] = subject.split(':', 2);
  const items = kind === 'feature' ? map.features : kind === 'surface' ? map.surfaces : kind === 'zone' ? map.zones : [];
  return items.find(i => i.data.id === id)?.data.title ?? id;
}

function detail(map: AppMap, kind: NodeKind, item: Surface | Feature | Zone, decisionScopes: Set<string>): NodeDetail {
  const key = `${kind}:${item.id}`;
  const control = controlFor(map, key);
  return {
    what: 'what' in item ? item.what : undefined,
    reach: 'reach' in item ? item.reach : undefined,
    entry: 'entry' in item ? (item.entry ?? []) : [],
    paths: 'paths' in item ? (item.paths ?? []) : [],
    owners: (item.owners ?? []).map(id => personName(map, id)),
    control: {
      critical: control.critical,
      line: controlLine(map, control),
      marks: control.marks.map(m => ({
        subject: m.subject,
        title: subjectTitle(map, m.subject),
        decides: deciderLabel(map, m.decides),
        attribution: attribution(map, m),
      })),
    },
    decisions: map.decisions.map(d => d.data).filter(d => decisionScopes.has(d.scope)).map(d => decisionView(map, d)),
    href: `/${ROUTES[kind]}/${item.id}`,
    ownMark: map.control.critical?.find(m => m.subject === key)?.decides ?? null,
    surfaceId: 'surface' in item ? item.surface : undefined,
  };
}

const anchorOut = (n: GraphNode): Point => ({ x: n.x + n.width, y: n.y + NODE_HEIGHT / 2 });
const anchorIn = (n: GraphNode): Point => ({ x: n.x, y: n.y + NODE_HEIGHT / 2 });

export function buildMapGraph(map: AppMap): MapGraph {
  const surfaces = map.surfaces.map(s => s.data).filter(s => !s.deprecated).sort(byTitle);
  const surfaceIds = new Set(surfaces.map(s => s.id));
  const zones = map.zones.map(z => z.data);
  const zoneIds = new Set(zones.map(z => z.id));

  // Features grouped under their surface, so each surface sits beside its own features.
  const features: Feature[] = surfaces.flatMap(s =>
    map.features.map(f => f.data).filter(f => f.surface === s.id && !f.deprecated).sort(byTitle)
  );
  const featureNodes: GraphNode[] = features.map((f, i) => ({
    key: `feature:${f.id}`,
    kind: 'feature',
    id: f.id,
    title: f.title,
    critical: controlFor(map, `feature:${f.id}`).critical,
    ...COLUMNS.feature,
    y: TOP + i * PITCH,
    detail: detail(map, 'feature', f, new Set([`feature:${f.id}`, `surface:${f.surface}`, ...(f.zones ?? []).map(z => `zone:${z}`)])),
  }));
  const featureY = new Map(featureNodes.map(n => [n.id, n.y]));

  // Each surface centres on its features, never closer than one row to the one above.
  let nextFree = TOP;
  const surfaceNodes: GraphNode[] = surfaces.map(s => {
    const ys = features.filter(f => f.surface === s.id).map(f => featureY.get(f.id)!);
    const centre = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : nextFree;
    const y = Math.max(centre, nextFree);
    nextFree = y + PITCH;
    const own = features.filter(f => f.surface === s.id).map(f => `feature:${f.id}`);
    return {
      key: `surface:${s.id}`,
      kind: 'surface',
      id: s.id,
      title: s.title,
      critical: controlFor(map, `surface:${s.id}`).critical,
      ...COLUMNS.surface,
      y,
      detail: detail(map, 'surface', s, new Set([`surface:${s.id}`, ...own])),
    };
  });

  // Zones ordered by the average row of the features that use them, which keeps edges from crossing much.
  const users = (z: Zone) => features.filter(f => f.zones?.includes(z.id)).map(f => featureY.get(f.id)!);
  const rank = (z: Zone) => {
    const ys = users(z);
    return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : Infinity;
  };
  const orderedZones = [...zones].sort((a, b) => rank(a) - rank(b) || byTitle(a, b));
  const zoneOffset = Math.max(0, ((features.length - zones.length) * PITCH) / 2);
  const zoneNodes: GraphNode[] = orderedZones.map((z, i) => ({
    key: `zone:${z.id}`,
    kind: 'zone',
    id: z.id,
    title: z.title,
    meta: z.paths?.[0],
    critical: controlFor(map, `zone:${z.id}`).critical,
    ...COLUMNS.zone,
    y: TOP + zoneOffset + i * PITCH,
    detail: detail(map, 'zone', z, new Set([`zone:${z.id}`])),
  }));

  const nodes = [...surfaceNodes, ...featureNodes, ...zoneNodes];
  const byKey = new Map(nodes.map(n => [n.key, n]));
  const edge = (from: string, to: string): GraphEdge => ({ from, to, a: anchorOut(byKey.get(from)!), b: anchorIn(byKey.get(to)!) });
  const edges: GraphEdge[] = [
    ...features.filter(f => surfaceIds.has(f.surface)).map(f => edge(`surface:${f.surface}`, `feature:${f.id}`)),
    ...features.flatMap(f => (f.zones ?? []).filter(z => zoneIds.has(z)).map(z => edge(`feature:${f.id}`, `zone:${z}`))),
  ];

  const bottom = Math.max(...nodes.map(n => n.y + NODE_HEIGHT), TOP);
  const present = new Set(nodes.map(n => n.key));
  return {
    width: COLUMNS.zone.x + COLUMNS.zone.width + PAD,
    height: bottom + PAD,
    lanes: [
      { x: COLUMNS.surface.x, label: `Surfaces · ${surfaceNodes.length}` },
      { x: COLUMNS.feature.x, label: `Features · ${featureNodes.length}` },
      { x: COLUMNS.zone.x, label: `Zones · ${zoneNodes.length}` },
    ],
    nodes,
    edges,
    surfaceOptions: surfaces.map(s => ({ id: s.id, title: s.title })),
    summary: {
      surfaces: surfaceNodes.length,
      features: featureNodes.length,
      zones: zoneNodes.length,
      critical: (map.control.critical ?? [])
        .filter(m => present.has(m.subject))
        .map(m => ({ key: m.subject, title: subjectTitle(map, m.subject), decides: deciderLabel(map, m.decides) })),
      globalDecisions: map.decisions.map(d => d.data).filter(d => d.scope === 'global').map(d => decisionView(map, d)),
    },
  };
}

/**
 * The node and everything on its path: a surface with its features and their zones, a feature with its surface
 * and zones, a zone with the features that use it and their surfaces.
 */
export function relatedKeys(graph: MapGraph, key: string): Set<string> {
  const related = new Set([key]);
  const kind = key.split(':', 1)[0];
  const out = (k: string) => graph.edges.filter(e => e.from === k).map(e => e.to);
  const into = (k: string) => graph.edges.filter(e => e.to === k).map(e => e.from);
  if (kind === 'surface') {
    for (const f of out(key)) {
      related.add(f);
      out(f).forEach(z => related.add(z));
    }
  } else if (kind === 'feature') {
    [...into(key), ...out(key)].forEach(k => related.add(k));
  } else {
    for (const f of into(key)) {
      related.add(f);
      into(f).forEach(s => related.add(s));
    }
  }
  return related;
}
