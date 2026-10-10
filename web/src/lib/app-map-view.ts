import type { FlowSegment, GraphArc, GraphNode } from '@appmap/core';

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

export interface FlowLineView {
  id: string;
  title: string;
  steps: string[];
  segments: FlowSegment[];
}

export interface AppMapView {
  nodes: PlacedNode[];
  arcs: GraphArc[];
  start: string | null;
  mainDoors: string[];
  surfaceDoors: Record<string, string>;
  bands: Band[];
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

/** The arcs drawn between two places: both ends are placed, and no layer hides them. Doors are icons on their node. */
export function drawnArcs(view: AppMapView, layers: Layers): GraphArc[] {
  const placed = new Set(view.nodes.filter(n => n.box).map(n => n.id));
  const hidden = hiddenNodes(view, layers);
  return view.arcs.filter(
    a =>
      a.from !== null &&
      a.kind !== 'door' &&
      placed.has(drawnBy(view, a.from)) &&
      placed.has(drawnBy(view, a.to)) &&
      drawnBy(view, a.from) !== drawnBy(view, a.to) &&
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
export function lanternLight(view: AppMapView, arcs: readonly GraphArc[], selection: Selection): { nodes: Set<string>; arcs: Set<string> } {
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
export function arcLanes(view: AppMapView, arcs: readonly GraphArc[]): Map<string, number> {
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
