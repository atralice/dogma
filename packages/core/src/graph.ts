import type { AppMap, AppNode, Arc, ArcKind, ControlKind, NodeKind, Picture, View } from './types.js';
import { CONTROL_WEIGHTS } from './types.js';

// The app map as one graph (docs/design/APP_MAP.md): every node, and every arc with the facts that the map derives.
// It has no file paths and no modules: the map shows no code (D-177-1). The files store only what a person or an agent
// reads in the code. This module derives the rest, so the CLI, the web app and the preview agree: the kind of an arc
// (good or error, from the node it lands on), its lock (the roles of that node), its width (from its control), doors as
// arcs from outside, and the states of a screen as nodes. It is pure and has no layout.

export type GraphNodeKind = NodeKind | 'state';

export interface GraphNode {
  /** The node id, or `<screen>.<state>` for a state. */
  id: string;
  kind: GraphNodeKind;
  title: string;
  what?: string;
  /** States: their screen. */
  screen?: string;
  /** Screens: the ids of their states, in file order. The screen itself is the default state. */
  states: string[];
  surface?: string;
  zone?: string;
  /** Audience ids. A state has the roles of its screen. Empty: everyone has it. */
  roles: string[];
  error: boolean;
  /** The address of its door. A state has none. */
  address?: string;
  /** It has a main door. */
  main: boolean;
  feature?: string;
  /** The picture of its intended view (D-66). */
  picture?: string;
  /** Its picture for each view, when the map has more than one (D-66). */
  pictures?: { phone?: string; desktop?: string };
  /** The device it is made for: its own, else its surface's, else desktop (D-65). */
  view: View;
  /** third-party: the company. */
  owner?: string;
}

export interface GraphArc {
  /** `<from>>index` for an arc in a file, `door:<to>` for a door. Stable while the files do not move arcs. */
  id: string;
  /** Null: the arc starts outside the map. Only a door does. */
  from: string | null;
  to: string;
  name?: string;
  control?: ControlKind;
  /** From the control, or its own weight. Null: the system starts the arc. */
  weight: number | null;
  kind: ArcKind | 'door';
  /** It lands on an error node, so it is an error arc. */
  error: boolean;
  /** The roles of the node it lands on. Empty: the arc is open to every role. */
  lock: string[];
  inputs: string[];
  menu: boolean;
  /** A screenshot of the control. */
  picture?: string;
  /** The action that the arc goes through: the check of a door, or the check of the door that a link in a message opens. The map draws the check. */
  via?: string;
  /** Doors: the address, or the schedule of a clock door. */
  address?: string;
  schedule?: string;
  main?: boolean;
  singleUse?: boolean;
}

export interface AppGraph {
  nodes: GraphNode[];
  arcs: GraphArc[];
  /** Nodes with a main door, by title. */
  mainDoors: string[];
  /** The default main door of each surface: its first main door by title. */
  surfaceDoors: Record<string, string>;
  /** Where the map opens: `start` in appmap.yaml, else the first main door. Null when no node has a main door. */
  start: string | null;
}

const byTitle = (a: { title: string; id: string }, b: { title: string; id: string }) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** The arc's weight: its own, else its control's. Null when the system starts it. */
export function arcWeight(arc: Pick<Arc, 'control' | 'weight'>): number | null {
  if (typeof arc.weight === 'number' && arc.weight > 0) return arc.weight;
  return arc.control && arc.control in CONTROL_WEIGHTS ? CONTROL_WEIGHTS[arc.control] : null;
}

/** The picture of the intended view, and both pictures when the map gives one for each view (D-66). */
function pictureOf(p: Picture | undefined, view: View): { picture?: string; pictures?: { phone?: string; desktop?: string } } {
  if (!p) return {};
  if (typeof p === 'string') return { picture: p };
  return { picture: p[view] ?? p.phone ?? p.desktop, pictures: { phone: p.phone, desktop: p.desktop } };
}

export function buildGraph(map: AppMap): AppGraph {
  const files = (map.nodes ?? []).map(n => n.data).filter((n): n is AppNode => !!n && typeof n.id === 'string');

  const surfaceView = new Map((map.surfaces ?? []).map(f => f.data).filter(Boolean).map(f => [f.id, f.view]));
  const nodes: GraphNode[] = [];
  for (const n of files) {
    const view: View = n.view ?? (n.surface ? surfaceView.get(n.surface) : undefined) ?? 'desktop';
    const states = Array.isArray(n.states) ? n.states.filter(s => s && typeof s.id === 'string') : [];
    const base = {
      surface: n.surface,
      zone: n.zone,
      roles: list(n.roles),
      feature: n.feature,
    };
    nodes.push({
      id: n.id,
      kind: n.kind,
      title: n.title,
      what: n.what,
      states: states.map(s => `${n.id}.${s.id}`),
      ...base,
      error: n.error === true,
      address: n.door?.address,
      main: n.door?.main === true,
      ...pictureOf(n.picture, view),
      view,
      owner: n.owner,
    });
    for (const s of states) {
      nodes.push({ id: `${n.id}.${s.id}`, kind: 'state', title: s.title, screen: n.id, states: [], ...base, error: s.error === true, main: false, ...pictureOf(s.picture, view), view });
    }
  }
  const byId = new Map(nodes.map(n => [n.id, n]));

  const arcs: GraphArc[] = [];
  const addArcs = (from: string, own: unknown) => {
    if (!Array.isArray(own)) return;
    own.forEach((a: Arc, i: number) => {
      // An arc names a node id, or `<screen>.<state>`. An arc that names nothing is not drawn.
      if (!a || typeof a.to !== 'string' || !byId.has(a.to)) return;
      const to = a.to;
      const target = byId.get(to)!;
      // A link in a message goes through the check of the door of the node it opens, so the check is drawn one time.
      const check = byId.get(from)?.kind === 'message' ? files.find(f => f.id === to)?.door?.action : undefined;
      arcs.push({
        id: `${from}>${i}`,
        from,
        to,
        name: a.name,
        control: a.control,
        weight: arcWeight(a),
        kind: a.kind === 'side-effect' ? 'side-effect' : 'move',
        error: target.error,
        lock: target.roles,
        inputs: list(a.inputs),
        menu: a.menu === true,
        picture: a.picture,
        via: check && byId.has(check) ? check : undefined,
      });
    });
  };
  for (const n of files) {
    addArcs(n.id, n.arcs);
    for (const s of Array.isArray(n.states) ? n.states : []) if (s && typeof s.id === 'string') addArcs(`${n.id}.${s.id}`, s.arcs);
  }
  for (const n of files) {
    const d = n.door;
    if (!d || typeof d !== 'object') continue;
    const target = byId.get(n.id)!;
    arcs.push({
      id: `door:${n.id}`,
      from: null,
      to: n.id,
      weight: null,
      kind: 'door',
      error: target.error,
      lock: target.roles,
      inputs: [],
      menu: false,
      via: d.action && byId.has(d.action) ? d.action : undefined,
      address: d.address,
      schedule: d.schedule,
      main: d.main === true,
      singleUse: d.single_use === true,
    });
  }

  const mains = nodes.filter(n => n.main).sort(byTitle);
  const surfaceDoors: Record<string, string> = {};
  for (const n of mains) if (n.surface && !surfaceDoors[n.surface]) surfaceDoors[n.surface] = n.id;
  const configured = map.config.start;
  const start = configured && byId.get(configured)?.main ? configured : (mains[0]?.id ?? null);

  return {
    nodes,
    arcs,
    mainDoors: mains.map(n => n.id),
    surfaceDoors,
    start,
  };
}

/** The arcs that leave `id`, in file order. */
const arcsFrom = (graph: AppGraph, id: string) => graph.arcs.filter(a => a.from === id);

export interface FlowSegment {
  from: string;
  to: string;
  /** The heaviest way from one step to the next: one arc, or arcs through action dots. Null: no way in the map. */
  arcs: string[] | null;
}

/**
 * A flow as a line: between two steps, the heaviest way from one to the next. A way is one arc, or a chain of arcs
 * through actions (closed dots). When several ways join two steps, the flow shows the heaviest (brief, Navigation).
 */
export function flowLine(graph: AppGraph, steps: readonly string[]): FlowSegment[] {
  const kind = new Map(graph.nodes.map(n => [n.id, n.kind]));
  const ways = (from: string, to: string): string[][] => {
    const found: string[][] = [];
    const walk = (at: string, path: string[], seen: Set<string>) => {
      for (const a of arcsFrom(graph, at)) {
        if (a.to === to) found.push([...path, a.id]);
        else if (kind.get(a.to) === 'action' && !seen.has(a.to)) walk(a.to, [...path, a.id], new Set([...seen, a.to]));
      }
    };
    walk(from, [], new Set([from]));
    return found;
  };
  const weight = (path: string[]) => graph.arcs.find(a => a.id === path[0])?.weight ?? 0;
  return steps.slice(1).map((to, i) => {
    const from = steps[i];
    const all = ways(from, to).sort((a, b) => weight(b) - weight(a) || a.length - b.length);
    return { from, to, arcs: all[0] ?? null };
  });
}
