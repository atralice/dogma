import type { FlowSegment, GraphArc, GraphNode, TechArc, TechnicalSide } from '@appmap/core';

// The client side of the app map page: the shapes of the view model, the geometry of the lines, and what the
// lantern lights. Types and pure functions only, so the browser bundle does not load the map reader.

/** The card width of a place, and its height with the name and the address under it. */
export const CARD_W = 140;
export const CARD_H = Math.round(CARD_W * 0.62);
export const LABEL_H = 36;
/** Distance between two columns of places. Action dots sit in the middle, between two columns. */
export const COL = 320;
/** Distance between two rows of places. */
export const ROW = CARD_H + LABEL_H + 52;
/** Space between two surfaces, and around the map. */
export const BAND_GAP = 96;
export const PAD = 64;
/** Vertical space between two action dots in one column. */
export const DOT_GAP = 34;

export interface Box {
  x: number;
  y: number;
  w: number;
  /** Height of the card; the name and the address sit under it. Zero for an action dot. */
  h: number;
  /** A card, or a dot whose centre is (x, y). */
  shape: 'card' | 'dot';
}

export interface PlacedNode extends GraphNode {
  /** Absent for a node that the layout does not place: a state (it is in its closed stack), or the dot of a door. */
  box?: Box;
  /** What the wireframe of the card suggests. */
  wireframe?: 'page' | 'form' | 'list' | 'app';
}

export interface Band {
  /** A surface id, or `other` for places that no arc ties to a surface. */
  surface: string;
  title: string;
  y: number;
  height: number;
}

/** The frame of a zone: an area of the map with a name, around its places. It does not close. */
export interface ZoneFrame {
  id: string;
  title: string;
  surface: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FlowLineView {
  id: string;
  title: string;
  steps: string[];
  segments: FlowSegment[];
}

/** What the details of a place show: its code, its feature with the control line, and the modules that build it. */
export interface NodeDetails {
  entry: string[];
  modules: Array<{ id: string; title: string }>;
  feature?: { id: string; title: string; critical: boolean; control: string };
}

export interface ViewSource {
  id: string;
  kind: 'data' | 'service';
  title: string;
  what?: string;
  owner: 'ours' | 'third-party';
}

export interface AppMapView {
  details: Record<string, NodeDetails>;
  /** The technical side of each place: its modules, one step of what they use, and the data they touch. */
  tech: Record<string, TechnicalSide>;
  modules: Array<{ id: string; title: string }>;
  sources: ViewSource[];
  nodes: PlacedNode[];
  arcs: GraphArc[];
  start: string | null;
  mainDoors: string[];
  surfaceDoors: Record<string, string>;
  bands: Band[];
  zones: ZoneFrame[];
  width: number;
  height: number;
  flows: FlowLineView[];
  roles: Array<{ id: string; title: string }>;
  surfaces: Array<{ id: string; title: string }>;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * The points of a line from one box to another. A card joins on its sides, a dot at its centre. A line that goes
 * back or stays in its column dips under both boxes. `lane` spreads two arcs between the same boxes apart, so each
 * control keeps its own arc (brief, rule 1 of arcs).
 */
export function arcPoints(from: Box, to: Box, lane = 0): Point[] {
  const dy = lane * 16;
  const mid = (b: Box) => (b.shape === 'dot' ? { x: b.x, y: b.y + dy } : { x: b.x + b.w / 2, y: b.y + b.h / 2 + dy });
  const a = mid(from), c = mid(to);
  const exit = from.shape === 'dot' ? a : { x: from.x + from.w, y: a.y };
  const enter = to.shape === 'dot' ? c : { x: to.x, y: c.y };
  if (enter.x - exit.x >= 24) return [exit, enter];
  // In the same column: bow out to the right, so the line does not cross the cards between the two.
  if (Math.abs(a.x - c.x) < 24) {
    const side = (b: Box, p: Point) => (b.shape === 'dot' ? p : { x: b.x + b.w, y: p.y });
    const s = side(from, a), e = side(to, c);
    return [s, { x: Math.max(s.x, e.x) + 44 + Math.abs(lane) * 14, y: (s.y + e.y) / 2 }, e];
  }
  // Back: leave from the bottom, dip under both, and come in from the bottom.
  const bottom = (b: Box, p: Point) => (b.shape === 'dot' ? p : { x: p.x, y: b.y + b.h });
  const s = bottom(from, a), e = bottom(to, c);
  const low = Math.max(s.y, e.y) + 46 + Math.abs(lane) * 12;
  return [s, { x: (s.x + e.x) / 2, y: low }, e];
}

/** Positions of a flow drawn as a line: its steps in order, left to right. Places that are not steps are not drawn. */
export function flowLayout(view: AppMapView, flowId: string): { boxes: Record<string, Box>; width: number; height: number } | null {
  const flow = view.flows.find(f => f.id === flowId);
  if (!flow) return null;
  const boxes: Record<string, Box> = {};
  const y = PAD + 40;
  flow.steps.forEach((id, i) => {
    const n = view.nodes.find(x => x.id === id);
    const x = PAD + i * (CARD_W + 180);
    boxes[id] = n?.kind === 'action' ? { x: x + CARD_W / 2, y: y + CARD_H / 2, w: 0, h: 0, shape: 'dot' } : { x, y, w: CARD_W, h: CARD_H, shape: 'card' };
  });
  // The action dots on the heaviest way between two steps sit between them.
  for (const seg of flow.segments) {
    const via = (seg.arcs ?? []).slice(0, -1).map(id => view.arcs.find(a => a.id === id)?.to).filter((x): x is string => !!x && !(x in boxes));
    const a = boxes[seg.from], b = boxes[seg.to];
    via.forEach((id, k) => {
      const t = (k + 1) / (via.length + 1);
      const ax = a.shape === 'dot' ? a.x : a.x + a.w, bx = b.shape === 'dot' ? b.x : b.x;
      boxes[id] = { x: ax + (bx - ax) * t, y: y + CARD_H / 2, w: 0, h: 0, shape: 'dot' };
    });
  }
  return { boxes, width: PAD * 2 + Math.max(1, flow.steps.length) * (CARD_W + 180), height: y + CARD_H + LABEL_H + PAD };
}

/** The layers show or hide one kind of thing, whatever the view (brief, Navigation). The technical layer comes with the details. */
export interface Layers {
  errors: boolean;
  sideEffects: boolean;
  menu: boolean;
}
export const DEFAULT_LAYERS: Layers = { errors: true, sideEffects: true, menu: false };

export type Selection = { kind: 'node'; id: string } | { kind: 'arc'; id: string };

/** The node that draws `id`: a state is drawn by its screen while its stack is closed. */
export function drawnBy(view: AppMapView, id: string): string {
  return view.nodes.find(n => n.id === id)?.screen ?? id;
}

/** The nodes that the layers hide: errors when the error layer is off. */
export function hiddenNodes(view: AppMapView, layers: Layers): Set<string> {
  return new Set(layers.errors ? [] : view.nodes.filter(n => n.error).map(n => n.id));
}

/**
 * The arcs drawn between two places: both ends are drawn, and no layer hides them. Doors are icons on their node.
 * A state is drawn by its screen while its stack is closed; `open` lists the open stacks.
 */
export function drawnArcs(view: AppMapView, layers: Layers, open: ReadonlySet<string> = new Set()): GraphArc[] {
  const placed = new Set(view.nodes.filter(n => n.box || (n.screen && open.has(n.screen))).map(n => n.id));
  const hidden = hiddenNodes(view, layers);
  const d = (id: string) => drawnWith(view, open, id);
  return view.arcs.filter(
    a =>
      a.from !== null &&
      a.kind !== 'door' &&
      placed.has(d(a.from)) &&
      placed.has(d(a.to)) &&
      d(a.from) !== d(a.to) &&
      !hidden.has(a.to) &&
      !hidden.has(a.from) &&
      (layers.menu || !a.menu) &&
      (layers.sideEffects || a.kind !== 'side-effect'),
  );
}

/**
 * What the lantern lights. A node: the node, all arcs from it (and from the states in its closed stack), and the
 * nodes they reach; an action is a closed dot on its arc, so the light goes on through it. An arc: the arc and the
 * two nodes that it joins. Ids are the drawn ones: a state lights its screen.
 */
export function lanternLight(view: AppMapView, arcs: readonly GraphArc[], selection: Selection, open: ReadonlySet<string> = new Set()): { nodes: Set<string>; arcs: Set<string> } {
  const drawnBy = (_: AppMapView, id: string) => drawnWith(view, open, id);
  const nodes = new Set<string>();
  const lit = new Set<string>();
  const kind = new Map(view.nodes.map(n => [n.id, n.kind]));
  if (selection.kind === 'arc') {
    const a = arcs.find(x => x.id === selection.id);
    if (a) {
      lit.add(a.id);
      nodes.add(drawnBy(view, a.from!));
      nodes.add(drawnBy(view, a.to));
    }
    return { nodes, arcs: lit };
  }
  const start = drawnBy(view, selection.id);
  nodes.add(start);
  const walk = (from: string, seen: Set<string>) => {
    for (const a of arcs.filter(x => drawnBy(view, x.from!) === from)) {
      lit.add(a.id);
      const to = drawnBy(view, a.to);
      nodes.add(to);
      if (kind.get(to) === 'action' && !seen.has(to)) walk(to, new Set([...seen, to]));
    }
  };
  walk(start, new Set([start]));
  return { nodes, arcs: lit };
}

/** The pairs of places that several arcs join: each arc gets its own lane, so two controls keep two lines. */
export function arcLanes(view: AppMapView, arcs: readonly GraphArc[], open: ReadonlySet<string> = new Set()): Map<string, number> {
  const drawnBy = (_: AppMapView, id: string) => drawnWith(view, open, id);
  const groups = new Map<string, string[]>();
  for (const a of arcs) {
    const key = [drawnBy(view, a.from!), drawnBy(view, a.to)].join('>');
    groups.set(key, [...(groups.get(key) ?? []), a.id]);
  }
  const lanes = new Map<string, number>();
  for (const ids of groups.values()) ids.forEach((id, i) => lanes.set(id, i - (ids.length - 1) / 2));
  return lanes;
}

/**
 * Moves arc labels apart so that no two of them cover each other: each label keeps its place on its line when it can,
 * else it moves down a step at a time. `width` estimates a label from its text.
 */
export function spreadLabels<T extends { at: Point; text: string }>(labels: readonly T[]): T[] {
  const W = (text: string) => Math.min(200, 28 + text.length * 7);
  const H = 24;
  const placed: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  return [...labels]
    .sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x)
    .map(l => {
      const w = W(l.text);
      let y = l.at.y;
      const hits = (yy: number) => placed.some(r => l.at.x - w / 2 < r.x1 && r.x0 < l.at.x + w / 2 && yy - H / 2 < r.y1 && r.y0 < yy + H / 2);
      for (let i = 0; i < 12 && hits(y); i++) y += H + 2;
      placed.push({ x0: l.at.x - w / 2, y0: y - H / 2, x1: l.at.x + w / 2, y1: y + H / 2 });
      return { ...l, at: { x: l.at.x, y } };
    });
}

/** A frame drawn around an open group: a stack of states, or an action with its modules. */
export interface Frame {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * An open stack: its states sit in a row to the right of the screen, inside a dashed frame. The screen keeps its
 * place. The frame covers what is under it while it is open: the view grows to include that part of the map.
 */
export function openStack(view: AppMapView, screen: string, box: Box): { boxes: Record<string, Box>; frame: Frame } {
  const n = view.nodes.find(x => x.id === screen)!;
  const boxes: Record<string, Box> = {};
  n.states.forEach((id, i) => {
    boxes[id] = { x: box.x + (i + 1) * (CARD_W + 72), y: box.y, w: CARD_W, h: CARD_H, shape: 'card' };
  });
  const right = box.x + (n.states.length + 1) * (CARD_W + 72) - 72;
  return { boxes, frame: { id: `stack:${screen}`, label: `${n.title} · ${n.states.length + 1} states`, x: box.x - 24, y: box.y - 34, w: right - box.x + 48, h: CARD_H + LABEL_H + 58 } };
}

/** The draw id of a node while some stacks are open: a state in an open stack is drawn by itself. */
export function drawnWith(view: AppMapView, open: ReadonlySet<string>, id: string): string {
  const screen = view.nodes.find(n => n.id === id)?.screen;
  return screen && !open.has(screen) ? screen : id;
}

export interface TechItem {
  /** `module:<id>` or `source:<id>`. */
  key: string;
  tag: 'module' | 'ours' | 'third-party';
  title: string;
  what?: string;
  x: number;
  y: number;
}

export const TECH_W = 196;
const TECH_H = 46;

/** Every module, source, link and technical arc of `ids`, once each. */
export function techOf(view: AppMapView, ids: Iterable<string>): TechnicalSide {
  const modules = new Set<string>(), sources = new Set<string>();
  const arcs = new Map<string, TechArc>(), links = new Map<string, { node: string; module: string }>();
  for (const id of ids) {
    const t = view.tech[id];
    if (!t) continue;
    t.modules.forEach(m => modules.add(m));
    t.sources.forEach(x => sources.add(x));
    t.arcs.forEach(a => arcs.set(`${a.from}>${a.to}`, a));
    t.links.forEach(l => links.set(`${l.node}>${l.module}`, l));
  }
  return { modules: [...modules], sources: [...sources], arcs: [...arcs.values()], links: [...links.values()] };
}

/**
 * The technical layer for what is lit: client modules (they build a screen) in a lane above, server modules (actions
 * run through them) in a lane below, then data sources and third-party services under them (sheet 7). The lanes are
 * layout only. Each box sits near the places it links to, and the boxes of a lane do not overlap.
 */
export function techLayout(view: AppMapView, side: TechnicalSide, boxOf: (id: string) => Box | undefined): { items: TechItem[]; lanes: Array<{ label: string; y: number; x: number; w: number }> } {
  const places = side.links.map(l => boxOf(l.node)).filter((b): b is Box => !!b);
  if (!places.length && !side.modules.length) return { items: [], lanes: [] };
  const top = Math.min(...places.map(b => b.y));
  const bottom = Math.max(...places.map(b => b.y + b.h + LABEL_H));
  const left = Math.min(...places.map(b => b.x)) - 40;
  const width = Math.max(...places.map(b => b.x + b.w)) - left + 80;
  const kind = new Map(view.nodes.map(n => [n.id, n.kind]));
  const builds = (m: string) => side.links.some(l => l.module === m && kind.get(l.node) !== 'action');
  const client = side.modules.filter(m => builds(m));
  const server = side.modules.filter(m => !builds(m));
  const src = new Map(view.sources.map(x => [x.id, x]));
  const data = side.sources.filter(x => src.get(x)?.kind === 'data');
  const services = side.sources.filter(x => src.get(x)?.kind === 'service');
  const centre = (key: string, id: string): number => {
    const xs = key.startsWith('module:')
      ? side.links.filter(l => l.module === id).map(l => boxOf(l.node)).filter((b): b is Box => !!b).map(b => b.x + b.w / 2)
      : [];
    const via = side.arcs.filter(a => a.to === id).map(a => a.from);
    return xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : via.length ? -via.length : left + width / 2;
  };
  const items: TechItem[] = [];
  const lane = (ids: string[], key: 'module' | 'source', y: number) => {
    const wanted = ids.map(id => ({ id, x: centre(`${key}:${id}`, id) })).sort((a, b) => a.x - b.x || a.id.localeCompare(b.id));
    let floor = -Infinity;
    for (const w of wanted) {
      const placedFrom = (id: string) => items.filter(i => side.arcs.some(a => a.to === w.id && `module:${a.from}` === i.key)).map(i => i.x + TECH_W / 2);
      const prefer = w.x < 0 ? (placedFrom(w.id)[0] ?? left + width / 2) : w.x;
      const x = Math.max(prefer - TECH_W / 2, floor + 24);
      floor = x + TECH_W;
      const s = src.get(w.id);
      const title = key === 'module' ? (view.modules.find(m => m.id === w.id)?.title ?? w.id) : (s?.title ?? w.id);
      items.push({ key: `${key}:${w.id}`, tag: key === 'module' ? 'module' : s?.owner === 'ours' ? 'ours' : 'third-party', title, what: key === 'source' ? s?.what : undefined, x, y });
    }
  };
  const yClient = top - TECH_H - 96, yServer = bottom + 72, yData = yServer + TECH_H + 64;
  lane(client, 'module', yClient);
  lane(server, 'module', yServer);
  lane(data, 'source', yData);
  lane(services, 'source', yData);
  // Data on the left of the lane, third parties on the right: one lane each would cross more lines.
  const lanes = [
    client.length && { label: 'Client', y: yClient - 22, x: left, w: width },
    server.length && { label: 'Server', y: yServer - 22, x: left, w: width },
    (data.length || services.length) && { label: data.length && services.length ? 'Data · third parties' : data.length ? 'Data' : 'Third parties', y: yData - 22, x: left, w: width },
  ].filter((l): l is { label: string; y: number; x: number; w: number } => !!l);
  return { items, lanes };
}

/** The centre box of a technical item, for its lines. */
export const techBox = (i: TechItem): Box => ({ x: i.x, y: i.y, w: TECH_W, h: TECH_H, shape: 'card' });

/**
 * The way the pointer walks from `from` to `to`: one move arc, or move arcs through action dots, none locked for the
 * role. A side effect does not move the pointer. Null when there is no such way.
 */
export function walk(view: AppMapView, from: string, to: string, role: string): string[] | null {
  const kind = new Map(view.nodes.map(n => [n.id, n.kind]));
  const holder = (id: string) => view.nodes.find(n => n.id === id)?.screen ?? id;
  const ok = (a: GraphArc) => a.from !== null && a.kind === 'move' && !(a.lock.length && !a.lock.includes(role));
  const found: string[][] = [];
  const go = (at: string, path: string[], seen: Set<string>) => {
    for (const a of view.arcs.filter(x => ok(x) && holder(x.from!) === at)) {
      const t = holder(a.to);
      if (t === to || a.to === to) found.push([...path, a.id]);
      else if (kind.get(t) === 'action' && !seen.has(t)) go(t, [...path, a.id], new Set([...seen, t]));
    }
  };
  go(holder(from), [], new Set([holder(from)]));
  return found.sort((a, b) => a.length - b.length)[0] ?? null;
}

/**
 * Pull: a lit place that sits far from the selection comes close to it while the selection lasts. The layout does
 * not change: the place goes back when you move on. Returns the boxes to draw instead, by node id.
 */
export function pulled(selected: Box, lit: Iterable<string>, boxOf: (id: string) => Box | undefined, far = 2.4 * COL): Record<string, Box> {
  const c = { x: selected.x + selected.w / 2, y: selected.y + selected.h / 2 };
  const r = 1.4 * COL;
  const wanted = [...lit]
    .map(id => ({ id, b: boxOf(id) }))
    .filter((x): x is { id: string; b: Box } => !!x.b)
    .map(x => ({ ...x, d: Math.hypot(x.b.x + x.b.w / 2 - c.x, x.b.y + x.b.h / 2 - c.y), a: Math.atan2(x.b.y + x.b.h / 2 - c.y, x.b.x + x.b.w / 2 - c.x) }))
    .filter(x => x.d > far)
    .sort((p, q) => p.a - q.a || p.id.localeCompare(q.id));
  // On a ring around the selection, on the side where each place is, never closer than a card to the next.
  const gap = (CARD_H + LABEL_H + 24) / r;
  const out: Record<string, Box> = {};
  let last = -Infinity;
  for (const w of wanted) {
    const a = Math.max(w.a, last + gap);
    last = a;
    out[w.id] = { ...w.b, x: c.x + Math.cos(a) * r - w.b.w / 2, y: c.y + Math.sin(a) * r - w.b.h / 2 };
  }
  return out;
}

/** An open action: the modules that it runs through in a row under its dot, and the data they touch under them (sheet 4). */
export function openAction(view: AppMapView, id: string, dot: Box): { items: TechItem[]; frame: Frame } {
  const side = view.tech[id] ?? { modules: [], sources: [], arcs: [], links: [] };
  const src = new Map(view.sources.map(x => [x.id, x]));
  const row = (keys: Array<{ key: string; tag: TechItem['tag']; title: string; what?: string }>, y: number) =>
    keys.map((k, i) => ({ ...k, x: dot.x - (keys.length * (TECH_W + 24) - 24) / 2 + i * (TECH_W + 24), y }));
  const modules = row(side.modules.map(m => ({ key: `module:${m}`, tag: 'module' as const, title: view.modules.find(x => x.id === m)?.title ?? m })), dot.y + 56);
  const sources = row(side.sources.map(x => ({ key: `source:${x}`, tag: src.get(x)?.owner === 'ours' ? ('ours' as const) : ('third-party' as const), title: src.get(x)?.title ?? x, what: src.get(x)?.what })), dot.y + 56 + TECH_H + 48);
  const items = [...modules, ...sources];
  const xs = items.length ? items.map(i => i.x) : [dot.x];
  const x0 = Math.min(...xs) - 24, x1 = Math.max(...xs.map(x => x + TECH_W)) + 24;
  const title = view.nodes.find(n => n.id === id)?.title ?? id;
  return { items, frame: { id: `action:${id}`, label: `Action · ${title}`, x: Math.min(x0, dot.x - 120), y: dot.y + 22, w: Math.max(x1, dot.x + 120) - Math.min(x0, dot.x - 120), h: (sources.length ? 2 : 1) * (TECH_H + 48) + 24 } };
}
