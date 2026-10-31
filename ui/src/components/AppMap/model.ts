import type { ArcControl } from './MapArcs.js';
import type { Box } from './geometry.js';

// The app map as data, and the rules the map follows on the client (docs/design/APP_MAP.md): the view model that the
// layout makes, what the lantern lights, where an open group puts its parts, and how the pointer walks. Pure and plain
// JSON: the web app builds a view model from a repo's map, and the gallery builds small ones.

/** A place of the graph, as core's buildGraph gives it. A state is a node with its `screen`. */
export interface AppMapGraphNode {
  id: string;
  kind: 'screen' | 'message' | 'third-party' | 'cli' | 'action' | 'state';
  title: string;
  what?: string;
  screen?: string;
  states: string[];
  surface?: string;
  zone?: string;
  roles: string[];
  error: boolean;
  address?: string;
  main: boolean;
  feature?: string;
  /** The picture of its intended view. */
  picture?: string;
  /** Its picture for each view, when the map has more than one (D-66). */
  pictures?: { phone?: string; desktop?: string };
  /** The device it is made for (D-70). */
  view?: 'phone' | 'desktop';
  owner?: string;
}

/** A way between two places, with what the map derives: weight, lock, error. `from` is null for a door. */
export interface AppMapGraphArc {
  id: string;
  from: string | null;
  to: string;
  name?: string;
  control?: ArcControl;
  weight: number | null;
  kind: 'move' | 'side-effect' | 'door';
  error: boolean;
  lock: string[];
  inputs: string[];
  menu: boolean;
  /** The address of a screenshot of the control, repo-relative. */
  picture?: string;
  via?: string;
  address?: string;
  schedule?: string;
  main?: boolean;
  singleUse?: boolean;
}

/** Between two steps of a flow: the heaviest way, or null when the map has none. */
export interface AppMapFlowSegment {
  from: string;
  to: string;
  arcs: string[] | null;
}


/** The card width of a place, and its height with the name and the address under it. */
export const CARD_W = 140;
export const CARD_H = Math.round(CARD_W * 0.62);
export const LABEL_H = 36;
/** About how wide the name of an arc draws: its text, its input squares and a lock. The layout and the map share it. */
export const nameWidth = (a: Pick<AppMapGraphArc, 'name' | 'inputs' | 'lock' | 'picture'>) => {
  const text = a.name ? 28 + a.name.length * 7 + (a.lock.length ? 18 : 0) : 0;
  // A screenshot of the control shows in place of the name, a little wider than the name would be (D-61).
  return Math.min(220, a.picture ? text + 44 : text);
};
/** A screen made for a phone is a tall card, as a phone is (D-65). It fits the row of a card, with its name under it. */
export const PHONE_W = 58;
export const PHONE_H = 112;
/** The size of the card of a place: a phone screen is tall, the rest are wide. */
export const cardSize = (n: Pick<AppMapGraphNode, 'kind' | 'view'>) =>
  (n.kind === 'screen' || n.kind === 'state') && n.view === 'phone' ? { w: PHONE_W, h: PHONE_H } : { w: CARD_W, h: CARD_H };
/** Distance between two columns of places. */
export const COL = 320;
/** Where an action dot sits in the gap between two columns: past the middle, so the name of the arc into it has room. */
export const DOT_AT = 0.7;
/** Distance between two rows of places. */
export const ROW = CARD_H + LABEL_H + 52;
/** Space between two surfaces, and around the map. */
export const BAND_GAP = 96;
export const PAD = 64;
/** Vertical space between two action dots in one column. */
export const DOT_GAP = 42;

export interface PlacedNode extends AppMapGraphNode {
  /** Absent for a node that the layout does not place: a state (it is in its closed stack), or the dot of a door. */
  box?: Box;
  /** What the wireframe of the card suggests. */
  wireframe?: 'page' | 'form' | 'list' | 'app';
}

export interface SurfaceBand {
  /** A surface id, or `other` for places that no arc ties to a surface. */
  surface: string;
  title: string;
  x: number;
  y: number;
  width: number;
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
  segments: AppMapFlowSegment[];
}

/** What the details of a place show besides the place itself: its feature with the control line. No code (D-177-1). */
export interface NodeDetails {
  feature?: { id: string; title: string; critical: boolean; control: string };
}

/**
 * A place drawn one more time, near the places that lead to it, so that the layout does not turn around it (brief,
 * Surfaces and zones): a place in another surface, or an error page that many screens share. It stays one node.
 */
export interface PlaceCopy {
  /** `copy:<id>@<n>`: the key of its box. */
  key: string;
  /** The place it is a copy of. */
  id: string;
  box: Box;
}

/** The width of a copy: smaller than a card, so it reads as a pointer to the place. */
export const COPY_W = 96;

export interface AppMapView {
  details: Record<string, NodeDetails>;
  nodes: PlacedNode[];
  arcs: AppMapGraphArc[];
  start: string | null;
  mainDoors: string[];
  surfaceDoors: Record<string, string>;
  bands: SurfaceBand[];
  zones: ZoneFrame[];
  copies: PlaceCopy[];
  /** The copy that an arc lands on, by arc id, in place of the place itself. */
  copyOf: Record<string, string>;
  width: number;
  height: number;
  flows: FlowLineView[];
  roles: Array<{ id: string; title: string }>;
  surfaces: Array<{ id: string; title: string }>;
}

/** Room on a flow line between two cards, and before each action dot: the name of the arc into a dot sits there. */
const FLOW_GAP = 150;
const FLOW_DOT_ROOM = 170;
/** Room between the last dot before a card and the card. */
const FLOW_DOT_LEAD = 100;

/**
 * Positions of a flow drawn as a line: its steps in order, left to right. Places that are not steps are not drawn.
 * A place shows one time, at its first step (brief, Surfaces and zones): a flow that comes back to it draws the arc back.
 */
export function flowLayout(view: AppMapView, flowId: string): { boxes: Record<string, Box>; width: number; height: number } | null {
  const flow = view.flows.find(f => f.id === flowId);
  if (!flow) return null;
  const boxes: Record<string, Box> = {};
  const y = PAD + 40;
  const steps = [...new Set(flow.steps)];
  // The action dots on the heaviest way between two steps: each one gets room for the name of the arc into it.
  const via = (seg: AppMapFlowSegment) =>
    (seg.arcs ?? []).slice(0, -1).map(id => view.arcs.find(a => a.id === id)?.to).filter((x): x is string => !!x && !steps.includes(x));
  // The segment that brings the line to a place for the first time. A flow can come back to a place, so the step before
  // a new place is not always the place before it on the line.
  const first = new Map<string, number>();
  flow.steps.forEach((id, i) => first.has(id) || first.set(id, i));
  const into = (id: string) => (first.get(id)! > 0 ? flow.segments[first.get(id)! - 1] : undefined);
  let x = PAD;
  steps.forEach((id, i) => {
    if (i > 0) {
      const seg = into(id);
      const dots = seg ? via(seg).length : 0;
      // An action step is a dot: it takes the room of its name, not of a card.
      const prev = view.nodes.find(nd => nd.id === steps[i - 1]);
      x += (prev?.kind === 'action' ? CARD_W / 2 : CARD_W) + (dots ? dots * FLOW_DOT_ROOM + FLOW_DOT_LEAD : FLOW_GAP);
    }
    const n = view.nodes.find(nd => nd.id === id);
    // A card has the shape it has on the map (a phone screen is tall), centred on the line of the flow.
    const size = n ? cardSize(n) : { w: CARD_W, h: CARD_H };
    boxes[id] = n?.kind === 'action' ? { x: x + CARD_W / 2, y: y + CARD_H / 2, w: 0, h: 0, shape: 'dot' } : { x: x + (CARD_W - size.w) / 2, y: y + CARD_H / 2 - size.h / 2, w: size.w, h: size.h, shape: 'card' };
  });
  for (const seg of flow.segments) {
    const a = boxes[seg.from], b = boxes[seg.to];
    const ax = a.shape === 'dot' ? a.x : a.x + a.w;
    const bx = b.x;
    via(seg).forEach((id, k, all) => {
      if (id in boxes) return;
      // The segment that brings the line to b: in the room before b, one name each. Any other (the flow comes back to
      // a place, or skips on to one it showed before): spread under the line between the two.
      const [lo, hi] = ax < bx ? [ax, bx] : [b.shape === 'dot' ? b.x : b.x + b.w, a.x];
      boxes[id] =
        into(seg.to) === seg
          ? { x: bx - FLOW_DOT_LEAD - (all.length - 1 - k) * FLOW_DOT_ROOM, y: y + CARD_H / 2, w: 0, h: 0, shape: 'dot' }
          : { x: lo + ((hi - lo) * (k + 1)) / (all.length + 1), y: y + CARD_H + LABEL_H + 40, w: 0, h: 0, shape: 'dot' };
    });
  }
  return { boxes, width: x + CARD_W + PAD, height: y + CARD_H / 2 + PHONE_H / 2 + LABEL_H + PAD + 60 };
}

/** A way out of a place, for a walk: the arcs it takes (through an action to one of its outcomes) and where it lands. */
export interface WalkWay {
  arcs: string[];
  to: string;
  name: string;
  /** The way of the flow: to its next step. */
  flow: boolean;
  /** The flow goes on there, but the map has no arc for it. */
  gap: boolean;
  error: boolean;
  locked: boolean;
}

/** A place a walk went through: the arcs it took there, and the step of the flow it is (none: a detour off the flow). */
export interface WalkStep {
  id: string;
  arcs: string[];
  step?: number;
  /** A walk that starts at a door with a check starts at the check: its action. The first fork is what it decides. */
  door?: string;
}

/**
 * The step of a flow that a walk is at when it lands on `id`, after it last knew step `last`: the first visit after it,
 * else the latest one before it (the walk went back), else none (the place is off the flow). A flow can come back to a
 * place, so the place alone does not tell the step.
 */
export function flowStepAt(steps: readonly string[], id: string, last: number): number | undefined {
  for (let j = last + 1; j < steps.length; j++) if (steps[j] === id) return j;
  for (let j = Math.min(last, steps.length - 1); j >= 0; j--) if (steps[j] === id) return j;
  return undefined;
}

/** The last step of the flow that a walk knew, or -1. */
export function lastFlowStep(walk: ReadonlyArray<WalkStep> | null | undefined): number {
  for (let i = (walk?.length ?? 0) - 1; i >= 0; i--) if (walk![i].step !== undefined) return walk![i].step!;
  return -1;
}

/**
 * The ways out of a place on a walk of a flow, the way of the flow first. `step` is the step of the flow the walk is at
 * (-1: off the flow). An arc into an action is a way to each of its outcomes. A side effect, a menu arc and a door move
 * no one, so they are not ways. A step of the flow with no arc to the next step still has the way of the flow, as a gap.
 */
export function walkWays(view: AppMapView, flow: FlowLineView, at: string, role: string, step: number = flow.steps.indexOf(at)): WalkWay[] {
  const nodes = new Map(view.nodes.map(n => [n.id, n]));
  const moves = (from: string) => view.arcs.filter(a => a.from === from && a.kind === 'move' && !a.menu && nodes.has(a.to));
  // No role chosen: every way is open.
  const shut = (a: AppMapGraphArc) => !!role && a.lock.length > 0 && !a.lock.includes(role);
  const ways: WalkWay[] = [];
  for (const a of moves(at)) {
    const n = nodes.get(a.to)!;
    const outs = n.kind === 'action' ? moves(n.id) : [];
    if (!outs.length) {
      ways.push({ arcs: [a.id], to: a.to, name: a.name ?? n.title, flow: false, gap: false, error: a.error, locked: shut(a) });
      continue;
    }
    // The name of the way: the control, then the outcome when it has one ("Log in · Back to the page in next").
    for (const b of outs) ways.push({ arcs: [a.id, b.id], to: b.to, name: [a.name ?? n.title, b.name].filter(Boolean).join(' · '), flow: false, gap: false, error: b.error, locked: shut(a) || shut(b) });
  }
  const next = step >= 0 && flow.steps[step] === at ? flow.steps[step + 1] : undefined;
  if (next !== undefined) {
    // The way of the flow is the flow's own arcs; when two arcs lead to the next step, not just the first of them.
    const seg = flow.segments[step];
    const same = (w: WalkWay) => !!seg?.arcs && w.arcs.length === seg.arcs.length && w.arcs.every((id, k) => id === seg.arcs![k]);
    const own = ways.find(same) ?? ways.find(w => w.to === next && !w.error && !w.locked) ?? ways.find(w => w.to === next);
    if (own) own.flow = true;
    else ways.push({ arcs: seg?.arcs ?? [], to: next, name: 'Next step', flow: true, gap: !seg?.arcs, error: false, locked: false });
  }
  return ways.sort((p, q) => Number(q.flow) - Number(p.flow) || Number(p.error) - Number(q.error));
}

/** The check of each door that names one: by node id, the action that runs before the place opens (`door.action`). */
export function doorChecks(view: AppMapView): Map<string, string> {
  return new Map(view.arcs.filter(a => a.kind === 'door' && a.via).map(a => [a.to, a.via!]));
}

/**
 * The ways out of the check of a door, on a walk: the door opens (the place itself, the way of the flow), or one of
 * the outcomes of the check, such as the log-in page with no session. A role that the door is locked for cannot open it.
 */
export function checkWays(view: AppMapView, at: string, action: string, role: string): WalkWay[] {
  const nodes = new Map(view.nodes.map(n => [n.id, n]));
  const shut = (lock: string[]) => !!role && lock.length > 0 && !lock.includes(role);
  const door = view.arcs.find(a => a.kind === 'door' && a.to === at);
  const outs = view.arcs.filter(a => a.from === action && a.kind === 'move' && nodes.has(a.to) && a.to !== at);
  return [
    { arcs: view.arcs.filter(a => a.from === action && a.to === at).map(a => a.id), to: at, name: 'The door opens', flow: true, gap: false, error: false, locked: shut(door?.lock ?? []) },
    // The check decides where a person goes: its outcomes are never locked.
    ...outs.map(a => ({ arcs: [a.id], to: a.to, name: a.name ?? nodes.get(a.to)!.title, flow: false, gap: false, error: a.error, locked: false })),
  ];
}

/**
 * A flow with a walk on it: a place that the walk goes to off the flow is a detour, in a row under the line, under the
 * place it came from (one column on when it comes from a detour). An action that a way goes through sits between its
 * two places, and the check of the first door before the first place. The line itself does not move.
 */
export function walkLayout(
  view: AppMapView,
  line: { boxes: Record<string, Box>; width: number; height: number },
  walk: ReadonlyArray<WalkStep>,
): { boxes: Record<string, Box>; width: number; height: number } {
  const boxes = { ...line.boxes };
  // A walk that starts at a door with a check: the dot of the check stands before the first place.
  const first = walk[0] && boxes[walk[0].id];
  if (walk[0]?.door && first && !(walk[0].door in boxes)) boxes[walk[0].door] = { x: first.x - 90, y: first.y + first.h / 2, w: 0, h: 0, shape: 'dot' };
  // A line of action dots only has no card: its row is where flowLayout puts the cards.
  const cards = Object.values(line.boxes).filter(b => b.shape === 'card').map(b => b.y);
  const top = cards.length ? Math.min(...cards) : PAD + 40;
  const row = top + CARD_H + LABEL_H + 120;
  const left = (b: Box) => (b.shape === 'dot' ? b.x - CARD_W / 2 : b.x);
  const free = (x: number) => !Object.values(boxes).some(b => b.shape === 'card' && b.y === row && Math.abs(b.x - x) < CARD_W + 40);
  let [width, height] = [line.width, line.height];
  for (const [i, w] of walk.entries()) {
    if (i === 0) continue;
    const from = boxes[walk[i - 1].id];
    if (!(w.id in boxes) && from) {
      let x = left(from) + (from.y === row ? COL : 0);
      while (!free(x)) x += COL;
      const kind = view.nodes.find(n => n.id === w.id)?.kind;
      boxes[w.id] = kind === 'action' ? { x: x + CARD_W / 2, y: row + CARD_H / 2, w: 0, h: 0, shape: 'dot' } : { x, y: row, w: CARD_W, h: CARD_H, shape: 'card' };
      width = Math.max(width, x + CARD_W + PAD);
      height = Math.max(height, row + CARD_H + LABEL_H + PAD);
    }
    // An action on the way, between the two places.
    const to = boxes[w.id];
    const act = w.arcs.length > 1 ? view.arcs.find(a => a.id === w.arcs[0])?.to : undefined;
    if (act && !(act in boxes) && from && to) {
      const [ax, bx] = [from.shape === 'dot' ? from.x : from.x + from.w, to.x];
      boxes[act] = { x: (ax + bx) / 2, y: (from.y + from.h / 2 + to.y + to.h / 2) / 2, w: 0, h: 0, shape: 'dot' };
    }
  }
  return { boxes, width, height };
}

/** The layers show or hide one kind of thing, whatever the view (brief, Navigation). */
export interface MapLayers {
  errors: boolean;
  sideEffects: boolean;
  /** The faint menu lines. A menu arc is never drawn as an arc: a menu is on most screens, so its arcs join everything. */
  menu: boolean;
  /** In the lantern, the lines of the places that are not lit, dark. Off (the default): only what the selection touches. */
  others?: boolean;
}
export const DEFAULT_MAP_LAYERS: MapLayers = { errors: true, sideEffects: true, menu: true, others: false };

export type MapSelection = { kind: 'node'; id: string } | { kind: 'arc'; id: string };

/** The nodes that the layers hide: errors when the error layer is off. */
export function hiddenNodes(view: AppMapView, layers: MapLayers): Set<string> {
  return new Set(layers.errors ? [] : view.nodes.filter(n => n.error).map(n => n.id));
}

/**
 * The arcs drawn between two places: both ends are drawn, and no layer hides them. Doors are icons on their node.
 * A state is drawn by its screen while its stack is closed; `open` lists the open stacks.
 */
export function drawnArcs(view: AppMapView, layers: MapLayers, open: ReadonlySet<string> = new Set(), faces: Readonly<Record<string, string>> = {}): AppMapGraphArc[] {
  // A stack card stands for one of its states, the screen itself by default: it shows the arcs of that state only.
  const stackOf = new Map<string, string>();
  for (const n of view.nodes) if (n.states.length) for (const id of [n.id, ...n.states]) stackOf.set(id, n.id);
  const onFace = (id: string) => {
    const st = stackOf.get(id);
    // The screen's own arcs always show: the card stays joined to the map. The other states show only as its face.
    return !st || open.has(st) || id === st || faces[st] === id;
  };
  const inStack = stackActions(view.nodes, view.arcs);
  const placed = new Set(view.nodes.filter(n => n.box || (n.screen && open.has(n.screen)) || open.has(inStack.get(n.id) ?? '')).map(n => n.id));
  const hidden = hiddenNodes(view, layers);
  const d = (id: string) => drawnWith(view, open, id);
  const kind = new Map(view.nodes.map(n => [n.id, n.kind]));
  // From an action back into a state of the closed stack of the screen that leads to it: a round trip inside the
  // stack. Closed, the stack is a deck (sheet 2); the fork shows when it opens.
  const roundTrip = (a: AppMapGraphArc) =>
    d(a.to) !== a.to && kind.get(d(a.from!)) === 'action' && view.arcs.some(x => x.to === a.from && x.from && d(x.from) === d(a.to));
  return view.arcs.filter(
    a =>
      a.from !== null &&
      a.kind !== 'door' &&
      !roundTrip(a) &&
      onFace(a.from!) &&
      onFace(a.to) &&
      placed.has(d(a.from)) &&
      placed.has(d(a.to)) &&
      d(a.from) !== d(a.to) &&
      !hidden.has(a.to) &&
      !hidden.has(a.from) &&
      !a.menu &&
      (layers.sideEffects || a.kind !== 'side-effect'),
  );
}

/**
 * What the lantern lights. A node: the node, all arcs from it and to it, and the nodes at their other ends; an action is a closed dot on its arc, so the light goes on through it. An arc: the arc and the
 * two nodes that it joins. Ids are the drawn ones: a state lights its screen.
 */
export function lanternLight(view: AppMapView, arcs: readonly AppMapGraphArc[], selection: MapSelection, open: ReadonlySet<string> = new Set()): { nodes: Set<string>; arcs: Set<string> } {
  const d = (id: string) => drawnWith(view, open, id);
  const nodes = new Set<string>();
  const lit = new Set<string>();
  const kind = new Map(view.nodes.map(n => [n.id, n.kind]));
  if (selection.kind === 'arc') {
    const a = arcs.find(x => x.id === selection.id);
    if (a) {
      lit.add(a.id);
      nodes.add(d(a.from!));
      nodes.add(d(a.to));
    }
    return { nodes, arcs: lit };
  }
  const start = d(selection.id);
  nodes.add(start);
  // The ways out (out) or the ways in: each arc at the place, and the place at its other end, on through action dots.
  const go = (at: string, out: boolean, seen: Set<string>) => {
    for (const a of arcs.filter(x => d(out ? x.from! : x.to) === at)) {
      lit.add(a.id);
      const next = d(out ? a.to : a.from!);
      nodes.add(next);
      if (kind.get(next) === 'action' && !seen.has(next)) go(next, out, new Set([...seen, next]));
    }
  };
  go(start, true, new Set([start]));
  go(start, false, new Set([start]));
  return { nodes, arcs: lit };
}

/** The pairs of places that several arcs join: each arc gets its own lane, so two controls keep two lines. */
export function arcLanes(view: AppMapView, arcs: readonly AppMapGraphArc[], open: ReadonlySet<string> = new Set()): Map<string, number> {
  const d = (id: string) => drawnWith(view, open, id);
  const groups = new Map<string, string[]>();
  for (const a of arcs) {
    const key = [d(a.from!), d(a.to)].join('>');
    groups.set(key, [...(groups.get(key) ?? []), a.id]);
  }
  const lanes = new Map<string, number>();
  for (const ids of groups.values()) ids.forEach((id, i) => lanes.set(id, i - (ids.length - 1) / 2));
  return lanes;
}


/** A frame drawn around an open group: a stack of states, an action, or the check of a door. */
export interface GroupFrame {
  id: string;
  label: string;
  /** A line inside the frame: what an empty group says. */
  note?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * An open stack: its states sit one column to the right of the screen, one under the other, inside a dashed frame
 * (sheet 2). An action dot that leads from the screen to its states sits between, and each arc from it goes to its own
 * row, so no arc crosses a card. The screen keeps its place. The frame covers what is under it while it is open.
 */
/** The most states in one column of an open stack. */
const STACK_ROWS = 5;

export function openStack(view: AppMapView, screen: string, box: Box, hidden: ReadonlySet<string> = new Set(), after = -Infinity): { boxes: Record<string, Box>; frame: GroupFrame } {
  const n0 = view.nodes.find(x => x.id === screen)!;
  // A state that a layer hides takes no room in the frame.
  const n = { ...n0, states: n0.states.filter(id => !hidden.has(id)) };
  const boxes: Record<string, Box> = {};
  // Past the action dots that the screen leads to, when a wide gap puts them past one column.
  const dots = view.arcs.filter(a => a.from === screen).map(a => view.nodes.find(x => x.id === a.to)).filter(x => x?.kind === 'action' && x.box).map(x => x!.box!.x);
  const x = Math.max(box.x + COL, after, ...dots.filter(d => d < box.x + 2 * COL).map(d => d + 54));
  // Many states open in columns of at most STACK_ROWS, so a big stack is a block, not one long column.
  n.states.forEach((id, i) => {
    boxes[id] = { x: x + Math.floor(i / STACK_ROWS) * (CARD_W + 60), y: box.y + (i % STACK_ROWS) * ROW, w: CARD_W, h: CARD_H, shape: 'card' };
  });
  const rows = Math.max(1, Math.min(STACK_ROWS, n.states.length));
  const cols = Math.max(1, Math.ceil(n.states.length / STACK_ROWS));
  return { boxes, frame: { id: `stack:${screen}`, label: `${n0.title} · ${n0.states.length + 1} states`, x: box.x - 24, y: box.y - 34, w: x - box.x + cols * CARD_W + (cols - 1) * 60 + 48, h: (rows - 1) * ROW + CARD_H + LABEL_H + 58 } };
}

/** The draw id of a node while some stacks are open: a state in an open stack is drawn by itself. */
const screenCache = new WeakMap<object, Map<string, string | undefined>>();
export function drawnWith(view: AppMapView, open: ReadonlySet<string>, id: string): string {
  let screens = screenCache.get(view.nodes);
  if (!screens) screenCache.set(view.nodes, (screens = new Map(view.nodes.map(n => [n.id, n.screen]))));
  const screen = screens.get(id) ?? stackActions(view.nodes, view.arcs).get(id);
  return screen && !open.has(screen) ? screen : id;
}

const stackActionCache = new WeakMap<object, Map<string, string>>();
/**
 * The actions inside a stack: an action that a screen or its states lead to, and that leads back into a state of that
 * screen, is part of the stack, with the screen's states (sheet 2). Closed, the card holds it; open, it shows between
 * the screen and the states. By action id, the screen.
 */
export function stackActions(nodes: readonly AppMapGraphNode[], arcs: readonly AppMapGraphArc[]): Map<string, string> {
  const hit = stackActionCache.get(arcs);
  if (hit) return hit;
  const screenOf = new Map<string, string>();
  for (const n of nodes) if (n.states.length) for (const id of [n.id, ...n.states]) screenOf.set(id, n.id);
  const kind = new Map(nodes.map(n => [n.id, n.kind]));
  const out = new Map<string, string>();
  for (const a of arcs) {
    if (!a.from || kind.get(a.to) !== 'action') continue;
    const screen = screenOf.get(a.from);
    // An error state is not a step of the stack: an action that comes back only to an error stays on the screen, in
    // the tray of each screen that starts it (D-67).
    if (screen && arcs.some(b => b.from === a.to && !b.error && screenOf.get(b.to) === screen && b.to !== screen)) out.set(a.to, screen);
  }
  stackActionCache.set(arcs, out);
  return out;
}

const stayActionCache = new WeakMap<object, Set<string>>();
/**
 * The actions that leave the person where they are: no arc leaves them but to an error, no door goes through them, and
 * a place starts them. The map draws no dot for them: the place that starts them holds them in its tray (D-62), and the
 * row of the tray names the errors (D-67). An action with a side effect keeps its dot, so its dotted line shows what it
 * causes (D-63).
 */
export function stayActions(nodes: readonly AppMapGraphNode[], arcs: readonly AppMapGraphArc[]): Set<string> {
  const hit = stayActionCache.get(arcs);
  if (hit) return hit;
  const kind = new Map(nodes.map(n => [n.id, n.kind]));
  const out = new Set<string>();
  for (const n of nodes) {
    if (n.kind !== 'action') continue;
    const into = arcs.filter(a => a.to === n.id);
    if (arcs.some(a => a.from === n.id && !a.error) || into.some(a => a.kind === 'door' || !a.from)) continue;
    if (into.some(a => kind.get(a.from!) !== 'action')) out.add(n.id);
  }
  stayActionCache.set(arcs, out);
  return out;
}

/**
 * An open action: a box in the place of its dot, that says what the action does (sheet 4). The arcs come to the box and
 * leave from it. The box shows no modules: the map shows no code (D-177-1).
 */
/**
 * What an open action box says: the first sentence of what the action does, cut at about two lines. The details
 * show all of it.
 */
export function actionBrief(what: string | undefined): string | undefined {
  if (!what) return undefined;
  const first = what.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? what;
  const cut = first.length > 120 ? `${first.slice(0, 120).replace(/\s+\S*$/, '')}…` : first;
  return cut.length < what.trim().length && !cut.endsWith('…') ? `${cut} …` : cut;
}

export function openAction(view: AppMapView, id: string, dot: Box): { box: Box; frame: GroupFrame } {
  const n = view.nodes.find(x => x.id === id);
  const label = `Action · ${n?.title ?? id}`;
  const note = actionBrief(n?.what);
  // Wide enough for the name in capitals and the close button; tall enough for what it does, at about 6.6 px a
  // letter and 25 px a line of the small text, so the text stays inside the box.
  const w = Math.max(320, Math.round(60 + label.length * 7.5));
  const lines = Math.ceil(((note ?? '').length * 6.6) / (w - 32));
  const h = Math.max(84, 52 + lines * 25);
  const box: Box = { x: dot.x - 12, y: dot.y - h / 2, w, h, shape: 'card' };
  return { box, frame: { id: `action:${id}`, label, note, x: box.x, y: box.y, w, h } };
}

/** One thing a person can do on a screen: a control, and where it takes them. */
export interface ScreenWay {
  arc: AppMapGraphArc;
  name: string;
  /** The place it lands on, when no action runs between. */
  to?: string;
  /** The action that runs first, with its outcomes: where the person goes when it works and when it fails. */
  action?: AppMapGraphNode;
  outcomes: Array<{ arc: AppMapGraphArc; to: string; error: boolean; stays: boolean }>;
  /** Places that the action changes for other people (side effects). */
  changes: string[];
  locked: boolean;
}

/**
 * What a person can do on a place, as if they used the app: each control with where it goes, the action between and
 * its outcomes; the menu apart; and the ways in. A state has the controls of its screen too.
 */
export function screenWays(view: AppMapView, at: string, role: string): { ways: ScreenWay[]; menu: ScreenWay[]; into: Array<{ from: string; name: string }> } {
  const nodes = new Map(view.nodes.map(n => [n.id, n]));
  const screen = nodes.get(at)?.screen ?? at;
  const here = new Set([screen, ...(nodes.get(screen)?.states ?? [])]);
  const shut = (a: AppMapGraphArc) => !!role && a.lock.length > 0 && !a.lock.includes(role);
  const seen = new Set<string>();
  const ways: ScreenWay[] = [], menu: ScreenWay[] = [];
  // A state's own controls first: they are what is new on the screen.
  const own = (x: AppMapGraphArc) => (x.from === at ? 0 : 1);
  for (const a of view.arcs.filter(x => x.kind === 'move' && (x.from === at || (x.from === screen && at !== screen)) && nodes.has(x.to)).sort((p, q) => own(p) - own(q))) {
    const n = nodes.get(a.to)!;
    const key = `${a.name ?? ''}>${a.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const act = n.kind === 'action' ? n : undefined;
    const outs = act ? view.arcs.filter(b => b.from === act.id && b.kind === 'move' && nodes.has(b.to)) : [];
    const way: ScreenWay = {
      arc: a,
      name: a.name ?? n.title,
      to: act ? undefined : a.to,
      action: act,
      outcomes: outs.map(b => ({ arc: b, to: b.to, error: b.error, stays: here.has(b.to) })).sort((p, q) => Number(p.error) - Number(q.error)),
      changes: act ? [...new Set(view.arcs.filter(b => b.from === act.id && b.kind === 'side-effect').map(b => b.to))] : [],
      // Locked by the arc, or because the place or the action it leads to is not for the role.
      locked: shut(a) || (!!role && n.roles.length > 0 && !n.roles.includes(role)),
    };
    (a.menu ? menu : ways).push(way);
  }
  // The ways in: from a place, or from the places whose action sends the person here.
  const into: Array<{ from: string; name: string }> = [];
  for (const a of view.arcs.filter(x => x.kind === 'move' && here.has(x.to) && x.from && !here.has(x.from))) {
    const f = nodes.get(a.from!);
    if (!f) continue;
    if (f.kind !== 'action') into.push({ from: f.id, name: a.name ?? f.title });
    else for (const b of view.arcs.filter(x => x.kind === 'move' && x.to === f.id && x.from && !here.has(x.from) && nodes.get(x.from)?.kind !== 'action')) into.push({ from: b.from!, name: `${b.name ?? f.title} · ${f.title}` });
  }
  const once = new Map(into.map(x => [`${x.from}|${x.name}`, x]));
  return { ways, menu, into: [...once.values()] };
}

/**
 * The name of a control, split: what the screen shows ("Sem N", "‹"), and a note that tells it apart from a control
 * with the same text ("encabezado de la semana"). A name with no note in parentheses is all text.
 */
export function controlName(name: string): { text: string; note?: string } {
  const m = name.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  if (!m || !m[1].trim()) return { text: name };
  return { text: m[1].trim(), note: m[2].trim() };
}
