import type { AppMap, Decider, Feature, Surface, Zone } from '@appmap/core';
import { attribution, controlFor, controlLine, deciderLabel, labelsFor, reduceMapDecisions } from '@appmap/core';
import { decisionView, e2eSummary, e2eView, ownerViews, type DecisionView, type E2ESummary, type E2EView, type OwnerView } from './glance';
import { featureGroupings, flowFeatures, flowsOf, type FeatureGroupings } from './flows';

// View model for the Map page: three lanes (groups → features → zones) laid out on a canvas,
// with what the side panel shows for each node. Deprecated parts are hidden, as everywhere else.
// Zones are the right lane in every view, and the Implementation page lists them.

export type NodeKind = 'surface' | 'feature' | 'zone';

/**
 * How the left lane groups features: by surface, by flow (the path a user follows to a goal), by role
 * (the kind of user, the `audiences` in appmap.yaml), or by the app they appear in. Features and zones are the same in every view.
 */
export type MapViewKind = 'surfaces' | 'flows' | 'roles' | 'apps';
export const MAP_VIEWS: ReadonlyArray<{ id: MapViewKind; label: string }> = [
  { id: 'surfaces', label: 'Surfaces' },
  { id: 'flows', label: 'Flows' },
  { id: 'roles', label: 'Roles' },
  { id: 'apps', label: 'Apps' },
];

/** The kind of a group node: a flow, a role or an app. */
export type GroupKind = 'flow' | 'role' | 'app';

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
  /** Empty is normal: no owner yet. */
  owners: OwnerView[];
  control: {
    critical: boolean;
    line: string;
    /** The marks that apply, strictest first, including inherited ones. */
    marks: Array<{ subject: string; title: string; decides: string; attribution: string }>;
  };
  decisions: DecisionView[];
  /** The e2e tests the map points to. Groups have none. */
  e2e?: E2EView;
  /** Path under `/r/<owner>/<repo>` of the node's own page. */
  href: string;
  /** The node's own critical mark, not an inherited one. Null when it has none. */
  ownMark: Decider | null;
  /** Features: their surface id. */
  surfaceId?: string;
  /** Surfaces and features: their own `appears_in` and `audiences` (not inherited). */
  appearsIn?: string[];
  audiences?: string[];
  /** Features: their flows (with the step), roles and apps, for moving between groupings. */
  groupings?: FeatureGroupings;
}

export interface GraphNode {
  /** `surface:<id>`, `feature:<id>`, `zone:<id>`, or for groups `flow:<id>`, `role:<id>` and `app:<id>`. */
  key: string;
  /** Groups (flows, roles, apps) draw as surfaces. */
  kind: NodeKind;
  /** Set on flow, role and app groups: no edits and no control of their own. Flows and roles have a page. */
  group?: GroupKind;
  id: string;
  title: string;
  /** The subject shown under the title, for surfaces and features. */
  subject?: string;
  /** Zones: their first glob. Groups: their feature count. */
  meta?: string;
  critical: boolean;
  /** Critical only through these shared zones; the canvas marks the zone, not every feature that uses it. */
  viaZones?: string[];
  x: number;
  y: number;
  width: number;
  /** Absent in views from `buildMapGraphs`: look it up in `details`. */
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
  /** Declared apps and audiences, for editing a node. */
  labelOptions: { apps: Array<{ id: string; title: string }>; audiences: Array<{ id: string; title: string }> };
  /** For the panel when nothing is selected. */
  summary: {
    surfaces: number;
    flows: number;
    roles: number;
    features: number;
    zones: number;
    critical: Array<{ key: string; title: string; decides: string }>;
    globalDecisions: DecisionView[];
    e2e: E2ESummary;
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
const LANE_LABEL: Record<MapViewKind, string> = { surfaces: 'Surfaces', flows: 'Flows', roles: 'Roles', apps: 'Apps' };
const GROUP_OF: Record<Exclude<MapViewKind, 'surfaces'>, GroupKind> = { flows: 'flow', roles: 'role', apps: 'app' };
/** Group pages, under `/r/<owner>/<repo>`. Apps have none. */
const GROUP_ROUTE: Partial<Record<GroupKind, string>> = { flow: 'fl', role: 'ro' };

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
    owners: ownerViews(map, item.owners),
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
    // Only the head of each decision chain; a replaced decision is history, not a rule.
    decisions: reduceMapDecisions(map).current.filter(d => decisionScopes.has(d.scope)).map(d => decisionView(map, d)),
    e2e: e2eView(map, key),
    href: `/${ROUTES[kind]}/${item.id}`,
    ownMark: map.control.critical?.find(m => m.subject === key)?.decides ?? null,
    surfaceId: 'surface' in item ? item.surface : undefined,
    appearsIn: 'appears_in' in item ? item.appears_in : undefined,
    audiences: kind !== 'zone' ? (item as Surface | Feature).audiences : undefined,
    groupings: kind === 'feature' ? featureGroupings(map, item as Feature) : undefined,
  };
}

const anchorOut = (n: GraphNode): Point => ({ x: n.x + n.width, y: n.y + NODE_HEIGHT / 2 });
const anchorIn = (n: GraphNode): Point => ({ x: n.x, y: n.y + NODE_HEIGHT / 2 });

interface Group {
  key: string;
  id: string;
  title: string;
  members: Feature[];
  /** Surfaces view: the surface itself. */
  surface?: Surface;
  /** Flows: what the flow is for. */
  what?: string;
}

export const NOT_SET = 'not-set';

/** The left lane for a view, with the present features each group holds (a feature can sit in several). */
function groupsFor(map: AppMap, view: MapViewKind, surfaces: Surface[], features: Feature[]): Group[] {
  if (view === 'surfaces') {
    return surfaces.map(s => ({ key: `surface:${s.id}`, id: s.id, title: s.title, surface: s, members: features.filter(f => f.surface === s.id) }));
  }
  const kind = GROUP_OF[view];
  let groups: Group[];
  if (view === 'flows') {
    // Members in step order, not by title: a flow is a path.
    groups = flowsOf(map).map(flow => ({ key: `flow:${flow.id}`, id: flow.id, title: flow.title, what: flow.what, members: flowFeatures(map, flow).map(s => s.feature) }));
  } else {
    const key = view === 'apps' ? 'appears_in' : 'audiences';
    const labels = (view === 'apps' ? map.config.apps : map.config.audiences) ?? [];
    groups = labels.map(l => ({
      key: `${kind}:${l.id}`,
      id: l.id,
      title: l.title,
      members: features.filter(f => labelsFor(map, f, key).some(x => x.id === l.id)),
    }));
  }
  const grouped = new Set(groups.flatMap(g => g.members.map(f => f.id)));
  const rest = features.filter(f => !grouped.has(f.id));
  const restTitle = view === 'flows' ? 'In no flow' : 'Not set';
  if (rest.length) groups.push({ key: `${kind}:${NOT_SET}`, id: NOT_SET, title: restTitle, members: rest });
  return groups.filter(g => g.members.length > 0);
}

function groupDetail(map: AppMap, group: Group, kind: GroupKind): NodeDetail {
  const critical = group.members.filter(f => controlFor(map, `feature:${f.id}`).critical).length;
  const route = group.id !== NOT_SET && GROUP_ROUTE[kind];
  const count = `${group.members.length} ${group.members.length === 1 ? 'feature' : 'features'}.`;
  return {
    what: group.what ? `${group.what} ${count}` : count,
    entry: [],
    paths: [],
    owners: [],
    control: {
      critical: critical > 0,
      line: critical ? `${critical} of ${group.members.length} features are critical.` : 'No feature here is critical.',
      marks: [],
    },
    decisions: [],
    href: route ? `/${route}/${group.id}` : '',
    ownMark: null,
  };
}

export function buildMapGraph(map: AppMap, view: MapViewKind = 'surfaces'): MapGraph {
  const surfaces = map.surfaces.map(s => s.data).filter(s => !s.deprecated).sort(byTitle);
  const surfaceIds = new Set(surfaces.map(s => s.id));
  const zones = map.zones.map(z => z.data);
  const zoneIds = new Set(zones.map(z => z.id));

  const present = map.features.map(f => f.data).filter(f => !f.deprecated && surfaceIds.has(f.surface)).sort(byTitle);
  const groups = groupsFor(map, view, surfaces, present);

  // Features in group order, so each group sits beside its own features. A feature in several groups is placed once.
  const placed = new Set<string>();
  const features: Feature[] = groups.flatMap(g => g.members.filter(f => !placed.has(f.id) && placed.add(f.id)));
  const featureNodes: GraphNode[] = features.map((f, i) => ({
    key: `feature:${f.id}`,
    kind: 'feature',
    id: f.id,
    title: f.title,
    subject: `feature:${f.id}`,
    ...(() => {
      const marks = controlFor(map, `feature:${f.id}`).marks;
      const viaZones = marks.length && marks.every(m => m.subject.startsWith('zone:')) ? marks.map(m => m.subject.slice(5)) : undefined;
      return { critical: marks.length > 0, viaZones };
    })(),
    ...COLUMNS.feature,
    y: TOP + i * PITCH,
    detail: detail(map, 'feature', f, new Set([`feature:${f.id}`, `surface:${f.surface}`, ...(f.zones ?? []).map(z => `zone:${z}`)])),
  }));
  const featureY = new Map(featureNodes.map(n => [n.id, n.y]));

  // Each group centres on its features, never closer than one row to the one above.
  let nextFree = TOP;
  const groupNodes: GraphNode[] = groups.map(g => {
    const ys = g.members.map(f => featureY.get(f.id)!);
    const centre = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : nextFree;
    const y = Math.max(centre, nextFree);
    nextFree = y + PITCH;
    const base = { key: g.key, kind: 'surface' as const, id: g.id, title: g.title, ...COLUMNS.surface, y };
    if (g.surface) {
      const own = g.members.map(f => `feature:${f.id}`);
      return {
        ...base,
        subject: g.key,
        critical: controlFor(map, g.key).critical,
        detail: detail(map, 'surface', g.surface, new Set([g.key, ...own])),
      };
    }
    const kind = GROUP_OF[view as Exclude<MapViewKind, 'surfaces'>];
    const d = groupDetail(map, g, kind);
    const meta = `${g.members.length} ${g.members.length === 1 ? 'feature' : 'features'}.`;
    return { ...base, key: g.key, group: kind, meta, critical: false, detail: d };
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

  const nodes = [...groupNodes, ...featureNodes, ...zoneNodes];
  const byKey = new Map(nodes.map(n => [n.key, n]));
  const edge = (from: string, to: string): GraphEdge => ({ from, to, a: anchorOut(byKey.get(from)!), b: anchorIn(byKey.get(to)!) });
  const edges: GraphEdge[] = [
    ...groups.flatMap(g => g.members.map(f => edge(g.key, `feature:${f.id}`))),
    ...features.flatMap(f => (f.zones ?? []).filter(z => zoneIds.has(z)).map(z => edge(`feature:${f.id}`, `zone:${z}`))),
  ];

  const bottom = Math.max(...nodes.map(n => n.y + NODE_HEIGHT), TOP);
  // Critical marks list surfaces too, in every view: a surface is still part of the map when another view groups by app.
  const shown = new Set([...surfaces.map(s => `surface:${s.id}`), ...featureNodes.map(n => n.key), ...zoneNodes.map(n => n.key)]);
  return {
    width: COLUMNS.zone.x + COLUMNS.zone.width + PAD,
    height: bottom + PAD,
    lanes: [
      // "Not set" and "In no flow" hold the rest; they are not a group of their own.
      { x: COLUMNS.surface.x, label: `${LANE_LABEL[view]} · ${groupNodes.filter(n => n.id !== NOT_SET).length}` },
      { x: COLUMNS.feature.x, label: `Features · ${featureNodes.length}` },
      { x: COLUMNS.zone.x, label: `Zones · ${zoneNodes.length}` },
    ],
    nodes,
    edges,
    surfaceOptions: surfaces.map(s => ({ id: s.id, title: s.title })),
    labelOptions: { apps: map.config.apps ?? [], audiences: map.config.audiences ?? [] },
    summary: {
      surfaces: surfaces.length,
      flows: flowsOf(map).length,
      roles: (map.config.audiences ?? []).length,
      features: featureNodes.length,
      zones: zoneNodes.length,
      critical: (map.control.critical ?? [])
        .filter(m => shown.has(m.subject))
        .map(m => ({ key: m.subject, title: subjectTitle(map, m.subject), decides: deciderLabel(map, m.decides) })),
      globalDecisions: reduceMapDecisions(map).current.filter(d => d.scope === 'global').map(d => decisionView(map, d)),
      e2e: e2eSummary(map),
    },
  };
}

export interface MapGraphs {
  views: Record<MapViewKind, MapGraph>;
  /** Details of every surface, feature and zone, by key, sent once for all views. Group nodes keep their own. */
  details: Record<string, NodeDetail>;
}

/** Every view of the map, for the Map page's view switcher. Node details are shared, not repeated per view. */
export function buildMapGraphs(map: AppMap): MapGraphs {
  const details: Record<string, NodeDetail> = {};
  const strip = (g: MapGraph): MapGraph => ({
    ...g,
    nodes: g.nodes.map(n => {
      if (n.group) return n;
      details[n.key] = n.detail;
      const { detail: _shared, ...rest } = n;
      return rest as GraphNode;
    }),
  });
  const views = Object.fromEntries(MAP_VIEWS.map(v => [v.id, strip(buildMapGraph(map, v.id))])) as Record<MapViewKind, MapGraph>;
  return { views, details };
}

/**
 * The node and everything on its path: a surface with its features and their zones, a feature with its surface
 * and zones, a zone with the features that use it and their surfaces.
 */
export function relatedKeys(graph: MapGraph, key: string): Set<string> {
  const related = new Set([key]);
  const kind = key.split(':', 1)[0];
  // Groups (surfaces, flows, roles, apps) lead to their features, like surfaces.
  const out = (k: string) => graph.edges.filter(e => e.from === k).map(e => e.to);
  const into = (k: string) => graph.edges.filter(e => e.to === k).map(e => e.from);
  if (kind !== 'feature' && kind !== 'zone') {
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
