import * as stylex from '@stylexjs/stylex';
import { Background, BackgroundVariant, ReactFlow, type Node as FlowNode, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './appMap.css';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { Button } from '../Button/Button.js';
import { colors } from '../../tokens/tokens.stylex.js';
import { CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandPalette, matches } from '../CommandPalette/CommandPalette.js';
import { KeyValue, type KeyValueItem } from '../KeyValue/KeyValue.js';
import { BareModal, Modal, ModalBody, ModalDescription, ModalHeader, ModalTitle } from '../Modal/Modal.js';
import { InlineCode } from '../CodeBlock/CodeBlock.js';
import { Text, TextLink } from '../Text/Text.js';
import { AppMapNode, PlacePicture } from './AppMapNode.js';
import { arcPoints, isVertical } from './geometry.js';
import { ArcLabel, MapArcs, arcWidth, pointAlong, type MapArc } from './MapArcs.js';
import { LayersControl, MapButton, MapControlBar, MapMenu, ViewSelector, ZoomSteps } from './MapControls.js';
import { ActionDot, FrameClose, MapFrame, MapPointer, TechBox } from './MapPieces.js';
import { useTween } from './useTween.js';
import {
  CARD_H,
  CARD_W,
  DEFAULT_MAP_LAYERS,
  LABEL_H,
  nameWidth,
  PAD,
  arcLanes,
  drawnArcs,
  drawnWith,
  flowLayout,
  hiddenNodes,
  lanternLight,
  openAction,
  openStack,
  stackActions,
  menuGroups,
  pullBoxes,
  techBox,
  techLayout,
  techSideOf,
  walkPath,
  type AppMapGraphArc,
  type AppMapView,
  type Box,
  type GroupFrame,
  type MapLayers,
  type MapSelection,
  type PlacedNode,
  type TechItem,
} from './model.js';

// The app map (docs/design/APP_MAP.md): the places of the app and the ways between them. It opens at a main door,
// in the lantern: the selected place, its arcs and the places they reach are lit; the rest keeps its place, dark.
// The pointer is where the person is: a move arc moves it, and the trail keeps the path walked. Double-click opens a
// stack of states or an action dot in place, or the details of a place or an arc. Scroll to zoom, drag to move,
// / to search.

export interface AppMapProps extends StyleProps {
  /** The view model: a graph with a position for each place (`layoutAppMap`). */
  view: AppMapView;
  /** The height of the map. Default: the height of its parent. */
  height?: number | string;
  /** Read by screen readers: "App map of atralice/appmap". */
  label?: string;
  /** The place to open at. Default: the start of the map. */
  initialSelected?: string;
  /** `whole`, or `flow:<id>`. Default: the lantern. */
  initialView?: string;
  /** A zone to light at first, with copies of the places that lead in or out. */
  initialZone?: string;
  /** The zoom step to open at: 0 surfaces, 1 zones, 2 screens, 3 inside a screen. Default 2. */
  initialStep?: number;
  initialLayers?: Partial<MapLayers & { technical: boolean }>;
  initialRole?: string;
  /** Keep the selection and the view in the address, so a link opens the same map. One map on the page only. */
  syncUrl?: boolean;
  /** / and ⌘K open the search from anywhere on the page. Off: only while the map has the focus. */
  shortcuts?: boolean;
  /** Links in the details. Without them, the details name the feature and the modules with no link. */
  hrefs?: { feature?: (id: string) => string; module?: (id: string) => string; picture?: (path: string) => string };
}

const KIND_WORD = { screen: 'Screen', state: 'State', message: 'Message', 'third-party': 'Third-party page', cli: 'CLI', action: 'Action' } as const;
const MIN_SCALE = 0.1;
/** Zoom shows what a thing is made of, in four steps (brief, Navigation). The scale picks the step. */
const STEPS = ['Surfaces', 'Zones', 'Screens', 'Inside a screen'];
const STEP_SCALE = [0.2, 0.45, 0.9, 1.25];
const stepOf = (scale: number) => (scale < 0.3 ? 0 : scale < 0.62 ? 1 : scale < 1.15 ? 2 : 3);
/** The smallest scale of each step: below it, `stepOf` reads the step before. */
const STEP_FLOOR = [MIN_SCALE, 0.3, 0.62, 1.15];
const COPY_W = 96;
/** How long the map waits after a click before it centres: the time of a double-click. */
const DOUBLE_CLICK_MS = 260;
/** The size on the screen of the names of surfaces and zones when the map is far: the map scales them up. */
const FAR_LABEL = 12;
/** The height the floating controls take at the top of the map. */
const CONTROLS_H = 56;
const MAX_SCALE = 1.6;
const TECH_LINE = { width: 1.2, tone: 'faint', arrow: true, vertical: true } as const;
/** A technical line between two boxes: down from one row to the next, or side to side in one row. */
function techPoints(p: Box, q: Box) {
  if (Math.abs(p.y - q.y) < 8) {
    const [l, r] = p.x < q.x ? [p.x + p.w, q.x] : [p.x, q.x + q.w];
    return { points: [{ x: l, y: p.y + p.h / 2 }, { x: r, y: q.y + q.h / 2 }], vertical: false };
  }
  return { points: [{ x: p.x + p.w / 2, y: q.y > p.y ? p.y + p.h : p.y }, { x: q.x + q.w / 2, y: q.y > p.y ? q.y : q.y + q.h }], vertical: true };
}


/**
 * Where the name of an arc goes: the middle of its line. A short line from the side of a card keeps the name clear of
 * the card; when the name is wider than the room before an action dot, it sits over the line, so the dot shows.
 */
function nameAt(a: AppMapGraphArc, points: Array<{ x: number; y: number }>, from: Box, to: Box) {
  const mid = pointAlong(points, 0.5);
  const [p, q] = [points[0], points[points.length - 1]];
  if (from.shape !== 'card' || p.x !== from.x + from.w || points.length !== 2 || Math.abs(q.y - p.y) > 12) return mid;
  const half = nameWidth(a) / 2;
  const x = Math.max(mid.x, p.x + 8 + half);
  const room = to.shape === 'dot' ? q.x - 12 : q.x - 8;
  return x + half <= room ? { x, y: mid.y } : { x, y: mid.y - 20 };
}

type Rect = { x0: number; y0: number; x1: number; y1: number };
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const NAME_H = 24;
/** Where along its line a name may sit, from the middle out. */
const SPOTS = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75, 0.2, 0.8, 0.15, 0.85];

/**
 * Where the names of arcs go, so that none covers a place, its name, an action dot or another name. Each name tries
 * spots along its own line, on the line first, then just over, under or beside it, and takes the first clear one; with
 * none clear, the spot it covers least, lit places counting more than dark ones.
 */
function placeNames<T extends { arc: AppMapGraphArc; at: { x: number; y: number }; points: Array<{ x: number; y: number }> }>(
  named: readonly T[],
  places: ReadonlyArray<{ box: Box | undefined; lit: boolean }>,
): T[] {
  // A card, its door and badges, its deck of states, and the name and address under it.
  const obstacles = places.flatMap(({ box: b, lit }) => {
    if (!b) return [];
    const r = b.shape === 'dot' ? { x0: b.x - 10, y0: b.y - 10, x1: b.x + 10, y1: b.y + 10 } : { x0: b.x - 6, y0: b.y - 14, x1: b.x + b.w + 14, y1: b.y + b.h + LABEL_H + 16 };
    return [{ r, weight: lit ? 10 : 1 }];
  });
  const placed: Rect[] = [];
  return named.map((n) => {
    const half = nameWidth(n.arc) / 2;
    const spots = [n.at, ...SPOTS.map((k) => pointAlong(n.points, k))];
    let best = { at: n.at, cost: Infinity, r: { x0: 0, y0: 0, x1: 0, y1: 0 } };
    // On the line first; then just over or under it; then beside it, where a line bows close past the cards.
    for (const [dx, dy] of [0, 40, 80, -40].flatMap((dx) => [0, -14, 14, -NAME_H, NAME_H, -36, 36].map((dy) => [dx, dy]))) {
      for (const p of spots) {
        const at = { x: p.x + dx, y: p.y + dy };
        const r = { x0: at.x - half, y0: at.y - NAME_H / 2, x1: at.x + half, y1: at.y + NAME_H / 2 };
        const cost = obstacles.reduce((c, o) => c + overlap(r, o.r) * o.weight, 0) + placed.reduce((c, q) => c + overlap(r, q) * 10, 0);
        if (cost < best.cost) best = { at, cost, r };
        if (cost === 0) break;
      }
      if (best.cost === 0) break;
    }
    placed.push(best.r);
    return { ...n, at: best.at };
  });
}

/**
 * A straight, level line that would cross a card on its way bows over the cards it crosses, as "sends the email" does
 * on sheet 7. Other lines keep their points.
 */
function overCards(points: Array<{ x: number; y: number }>, cards: Box[]) {
  if (points.length !== 2) return points;
  const [p, q] = points;
  if (Math.abs(q.y - p.y) > Math.abs(q.x - p.x)) return points;
  const crossed = cards.filter((b) =>
    [...Array(15)].some((_, i) => {
      const t = (i + 1) / 16;
      const [x, y] = [p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t];
      return x > b.x - 4 && x < b.x + b.w + 4 && y > b.y - 4 && y < b.y + b.h + LABEL_H;
    }),
  );
  if (!crossed.length) return points;
  return [p, { x: (p.x + q.x) / 2, y: Math.min(...crossed.map((b) => b.y)) - 34 }, q];
}

/** The second line under a card: the address, or what the place is when it has none. */
function metaOf(n: PlacedNode): string | undefined {
  if (n.address) return n.address;
  if (n.kind === 'third-party') return n.owner ? `third party · ${n.owner}` : 'third party';
  if (n.kind === 'message') return 'outside the app';
  // A state says that it is one: it has no address, and it shows inside its screen.
  if (n.kind === 'state') return n.error ? 'state · error' : 'state · no address';
  if (n.kind === 'screen') return n.error ? undefined : 'no address';
  return undefined;
}

const s = stylex.create({
  // clip, not hidden: focus on a place near the edge would scroll a hidden box, and the map would jump.
  root: { position: 'relative', overflow: 'clip', minHeight: 320 },
  // The map is moved, clicked and double-clicked, not read as text: no text selection on it. The details can be.
  noSelect: { userSelect: 'none', WebkitUserSelect: 'none' },
  layerBox: (w: number, h: number) => ({ position: 'relative', width: w, height: h }),
  stubCount: { fontSize: 10, lineHeight: '18px', pointerEvents: 'auto', cursor: 'help' },
  // The menu of a surface: drawn once, on the top edge of the surface, where the navigation is in the app.
  rail: {
    position: 'absolute',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 2,
    height: 22,
    paddingInline: 8,
    transform: 'translate(-50%, -50%)',
    borderRadius: 11,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    backgroundColor: colors.canvas,
    color: colors.inkFaint,
    fontSize: 11,
    whiteSpace: 'nowrap',
    pointerEvents: 'auto',
  },
  railTab: {
    borderWidth: 0,
    padding: '1px 6px',
    borderRadius: 8,
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    color: colors.inkMuted,
    font: 'inherit',
    cursor: 'pointer',
  },
  railTabDark: { color: colors.inkFaint, opacity: 0.6 },
  railTabSelected: { color: colors.accent },
  // A place that is an item of the menu: a small mark on its top edge, under the rail.
  menuMark: { position: 'absolute', transform: 'translate(-50%, -50%)', fontSize: 10, lineHeight: '12px', paddingInline: 3, color: colors.inkFaint, backgroundColor: colors.canvas, pointerEvents: 'auto', cursor: 'help' },
  surfaceSubtle: { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: colors.line, borderWidth: 1 },
  picture: { display: 'block', width: '100%', maxHeight: '60vh', objectFit: 'cover', objectPosition: 'top', marginBottom: 16, borderRadius: 8, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line },
  pictureWrap: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 16 },
  height: (h: number | string) => ({ height: h }),
  controls: { position: 'absolute', left: 16, top: 12, right: 16, zIndex: 5 },
  // The map fills its box; React Flow draws the dot grid, moves the map and drags its places.
  viewport: { position: 'absolute', inset: 0, overflow: 'clip', backgroundColor: colors.canvas },
  at: (left: number, top: number) => ({ position: 'absolute', left, top }),
  contents: { display: 'contents' },
  trail: { position: 'absolute', left: 16, bottom: 16, zIndex: 5, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', maxWidth: 'calc(100% - 32px)' },
  crumb: { display: 'inline-flex', gap: 6, alignItems: 'center' },
  wrap: (gap: number) => ({ display: 'inline-flex', flexWrap: 'wrap', gap }),
  sample: { display: 'block', width: 40, height: 0, borderTopWidth: 2, borderTopStyle: 'solid', borderTopColor: 'currentColor' },
  dashed: { borderTopStyle: 'dashed' },
  dotted: { borderTopStyle: 'dotted' },
  thin: { borderTopWidth: 1, opacity: 0.6 },
});

/** One kind of React Flow node for the whole map: it draws what the map gives it. At module scope, so React Flow keeps it. */
const NODE_TYPES = { el: ({ data }: NodeProps) => <>{(data as { el: ReactNode }).el}</> };
/** The radius of an action dot. */
const DOT_R = 8;

/** A small picture of how the map draws a layer. */
const Sample = ({ look }: { look: 'dashed' | 'dotted' | 'thin' }) => <span {...stylex.props(s.sample, s[look])} />;

/**
 * The app map: one graph of the places of an app and the ways between them, with the lantern, the whole map and the
 * flows, the layers, one role at a time, the pointer and its trail, groups that open in place, the technical layer and
 * four zoom steps. The Map page and the gallery both draw a map with it.
 */
export function AppMap({
  view,
  height: rootHeight,
  label = 'App map',
  initialSelected,
  initialView,
  initialZone,
  initialStep = 2,
  initialLayers,
  initialRole,
  syncUrl = false,
  shortcuts = false,
  hrefs,
  xstyle,
  className,
  style,
}: AppMapProps) {
  const byId = useMemo(() => new Map(view.nodes.map((n) => [n.id, n])), [view]);
  const known = (id: string | undefined) => (id && byId.has(id) ? id : undefined);
  const start = view.start ?? view.nodes.find((n) => n.box)?.id ?? '';
  const first = known(initialSelected) ?? start;
  const flowIds = new Set(view.flows.map((f) => `flow:${f.id}`));
  const [mode, setMode] = useState<string>(initialView === 'whole' || (initialView && flowIds.has(initialView)) ? initialView : 'lantern');
  const [openSet, setOpen] = useState<Set<string>>(() => new Set());
  const [selection, setSelection] = useState<MapSelection>({ kind: 'node', id: drawnWith(view, new Set(), first) });
  const [layers, setLayers] = useState<MapLayers & { technical: boolean }>({ ...DEFAULT_MAP_LAYERS, technical: false, ...initialLayers });
  const [role, setRole] = useState(initialRole ?? view.roles[0]?.id ?? '');
  // The pointer stands on a place, never on an action: opened at an action, it starts at the start of the map.
  const [trail, setTrail] = useState<string[]>(() => [drawnWith(view, new Set(), byId.get(first)?.kind === 'action' ? start : first)]);
  const [details, setDetails] = useState<MapSelection | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const [t, setT] = useState({ x: 0, y: 0, scale: STEP_SCALE[Math.min(3, Math.max(0, initialStep))] });
  const [size, setSize] = useState({ w: 1200, h: 720 });
  /** A zone that the person selected: its places are lit, with a copy of each place in no zone that leads in or out. */
  const [zoneFocus, setZoneFocus] = useState<string | null>(initialZone ?? null);
  const pointer = trail[trail.length - 1];
  const flowId = mode.startsWith('flow:') ? mode.slice(5) : null;
  const step = flowId ? 2 : stepOf(t.scale);
  // Open stacks and actions. A stack opens in place; the state selected when it closes is the face of its card
  // (`faces`): closed, the card shows that state and its arcs.
  const open = openSet;
  const [faces, setFaces] = useState<Record<string, string>>({});
  // Positions: the map's own, or a flow drawn as a line; then the states of open stacks; then pull, in the lantern.
  const line = useMemo(() => (flowId ? flowLayout(view, flowId) : null), [view, flowId]);
  // The node that draws an id. In a flow, a state that is a step has its own place on the line.
  const d = useCallback((id: string) => (line && id in line.boxes ? id : drawnWith(view, open, id)), [line, view, open]);
  const base = useCallback((id: string): Box | undefined => (line ? line.boxes[id] : byId.get(id)?.box), [line, byId]);
  const hidden = useMemo(() => hiddenNodes(view, layers), [view, layers]);
  /** Where a person dragged places to, from where the map puts them. */
  const [moved, setMoved] = useState<Record<string, { dx: number; dy: number }>>({});
  // Placement, by rules that every change goes through, so the map makes room and gives it back:
  // 1. a column whose places a layer hides gives its room back: the columns after it move left;
  // 2. an open group (a stack of states, or an action) takes the room it needs where it is: what it would cover, and
  //    all that is right of that, moves right;
  // 3. a place a person dragged keeps its move, with all that it holds.
  const placement = useMemo(() => {
    const boxes = new Map<string, Box>();
    for (const n of view.nodes) {
      const b = base(n.id);
      if (b) boxes.set(n.id, b);
    }
    const shiftFrom = (x0: number, dx: number, keep: ReadonlySet<string> = new Set()) => {
      for (const [id, b] of boxes) if (!keep.has(id) && b.x >= x0 - 1) boxes.set(id, { ...b, x: b.x + dx });
    };
    if (!line) {
      const cards = [...boxes].filter(([, b]) => b.shape === 'card');
      const cols = [...new Set(cards.map(([, b]) => b.x))].sort((p, q) => q - p);
      for (const [k, x] of cols.entries()) {
        const next = cols[k - 1];
        if (next === undefined || !cards.filter(([, b]) => b.x === x).every(([id]) => hidden.has(id))) continue;
        shiftFrom(next, x - next);
      }
    }
    const frames: GroupFrame[] = [];
    const items: Array<TechItem & { owner: string }> = [];
    /** The open group a place, frame or item is part of. */
    const owner = new Map<string, string>();
    const makeRoom = (region: Box, keep: ReadonlySet<string>) => {
      const under = [...boxes].filter(([id, b]) => !keep.has(id) && !hidden.has(id) && b.x < region.x + region.w + 24 && b.x + b.w > region.x - 24 && b.y < region.y + region.h + 24 && b.y + b.h + LABEL_H > region.y - 24);
      if (!under.length) return;
      const from = Math.min(...under.map(([, b]) => b.x));
      shiftFrom(from, region.x + region.w + 56 - from, keep);
    };
    // Stacks first, so an action inside a stack opens there; then left to right.
    const stackFirst = (id: string) => (byId.get(id)?.states.length ? 0 : 1);
    for (const id of [...open].sort((p, q) => stackFirst(p) - stackFirst(q) || (boxes.get(p)?.x ?? 0) - (boxes.get(q)?.x ?? 0))) {
      const n = byId.get(id);
      const b = boxes.get(id);
      if (!n || !b || hidden.has(id)) continue;
      if (n.states.length && b.shape === 'card') {
        // The actions between the screen and its own states are inside the stack, level with the screen; an open
        // one takes its room there.
        const inStack = stackActions(view.nodes, view.arcs);
        const inner = view.nodes.filter((x) => inStack.get(x.id) === id).map((x) => x.id);
        let after = -Infinity;
        for (const [k, x] of inner.entries()) {
          owner.set(x, id);
          const at: Box = { x: b.x + b.w + 150, y: b.y + b.h / 2 + k * 40, w: 0, h: 0, shape: 'dot' };
          const db = at;
          if (open.has(x) && db.shape === 'dot') {
            const g = openAction(view, x, at);
            boxes.set(x, g.box);
            frames.push(g.frame);
            for (const it of g.items) items.push({ ...it, owner: x });
            after = Math.max(after, g.box.x + g.box.w + 64);
          } else if (db.shape === 'dot') boxes.set(x, at);
        }
        const st = openStack(view, id, b, hidden, after);
        for (const [sid, sb] of Object.entries(st.boxes)) {
          boxes.set(sid, sb);
          owner.set(sid, id);
        }
        frames.push(st.frame);
        makeRoom({ ...st.frame, shape: 'card' }, new Set([id, ...inner, ...Object.keys(st.boxes)]));
      } else if (n.kind === 'action' && b.shape === 'dot' && !owner.has(id)) {
        const g = openAction(view, id, b);
        boxes.set(id, g.box);
        frames.push(g.frame);
        for (const it of g.items) items.push({ ...it, owner: id });
        makeRoom(g.box, new Set([id]));
        // The room it took moved what it holds: it sits where the room is.
        const nb = boxes.get(id)!;
        if (nb.x !== g.box.x) {
          const dx = nb.x - g.box.x;
          g.frame.x += dx;
          for (const it of items) if (it.owner === id) it.x += dx;
        }
      }
    }
    for (const f of frames) if (!owner.has(f.id)) owner.set(f.id, f.id.slice(f.id.indexOf(':') + 1));
    const holds = (id: string, k: string): boolean => {
      for (let o = owner.get(k), n = 0; o && n < 8; o = owner.get(o), n++) if (o === id) return true;
      return false;
    };
    for (const [id, m] of Object.entries(moved)) {
      const b = boxes.get(id);
      if (b) boxes.set(id, { ...b, x: b.x + m.dx, y: b.y + m.dy });
      for (const [k, kb] of boxes) if (k !== id && holds(id, k)) boxes.set(k, { ...kb, x: kb.x + m.dx, y: kb.y + m.dy });
      for (const f of frames) if (holds(id, f.id)) Object.assign(f, { x: f.x + m.dx, y: f.y + m.dy });
      for (const it of items) if (it.owner === id || holds(id, it.owner)) Object.assign(it, { x: it.x + m.dx, y: it.y + m.dy });
    }
    // A stack's frame holds what is in it, where it is now: a state or an action moved inside it grows the frame.
    for (const f of frames) {
      if (!f.id.startsWith('stack:')) continue;
      const screen = f.id.slice(6);
      const inside = [screen, ...[...owner].filter(([k, o]) => o === screen && boxes.has(k)).map(([k]) => k)]
        .map((k) => boxes.get(k)!)
        .map((b) => (b.shape === 'dot' ? { x: b.x - 10, y: b.y - 10, w: 20, h: 20 - LABEL_H } : b));
      const x0 = Math.min(...inside.map((b) => b.x)) - 24, y0 = Math.min(...inside.map((b) => b.y)) - 34;
      const x1 = Math.max(...inside.map((b) => b.x + b.w)) + 24, y1 = Math.max(...inside.map((b) => b.y + b.h + LABEL_H)) + 24;
      Object.assign(f, { x: x0, y: y0, w: Math.max(x1 - x0, 360), h: y1 - y0 });
    }
    // A frame inside another draws over it: the stacks first, then the actions.
    frames.sort((p, q) => Number(p.id.startsWith('action:')) - Number(q.id.startsWith('action:')));
    return { boxes, frames, items, owner };
  }, [view, base, line, hidden, open, byId, moved]);
  const placedBox = useCallback((id: string) => placement.boxes.get(id), [placement]);

  const arcs = useMemo<AppMapGraphArc[]>(() => {
    if (!flowId) return drawnArcs(view, layers, open, Object.fromEntries(Object.entries(faces).filter(([k]) => !open.has(k))));
    const flow = view.flows.find((f) => f.id === flowId)!;
    const ids = new Set(flow.segments.flatMap((s) => s.arcs ?? []));
    return view.arcs.filter((a) => ids.has(a.id));
  }, [view, layers, flowId, open, faces]);
  // In the whole map, the selection still has its one hop: the technical layer and pull read it.
  const hop = useMemo(() => lanternLight(view, arcs, selection, open), [view, arcs, selection, open]);
  // A focused zone: its places and the arcs between them.
  const zoneFocusData = zoneFocus ? view.zones.find((z) => z.id === zoneFocus) : undefined;
  const zoneLight = useMemo(() => {
    if (!zoneFocus) return null;
    const nodes = new Set(view.nodes.filter((n) => n.zone === zoneFocus && n.box).map((n) => n.id));
    const arcIds = new Set(arcs.filter((a) => nodes.has(d(a.from!)) && nodes.has(d(a.to))).map((a) => a.id));
    return { nodes, arcs: arcIds };
  }, [zoneFocus, view, arcs, d]);
  const light = mode === 'lantern' ? (zoneLight ?? hop) : null;
  const pulls = useMemo(() => {
    const out: Record<string, Box> = {};
    const sel = selection.kind === 'node' ? placedBox(d(selection.id)) : undefined;
    // Only a place far away comes close: the map keeps one shape, and the centring brings the near ones on screen.
    if (mode === 'lantern' && sel) Object.assign(out, pullBoxes(sel, [...hop.nodes].filter((id) => id !== d(selection.id) && !placement.owner.has(id)), placedBox));
    return out;
  }, [mode, selection, hop, placedBox, d, placement]);
  // What the map draws: the placement and the pulls, eased from where things were (useTween).
  const target = useMemo(() => {
    const m = new Map<string, Box>();
    for (const [id, b] of placement.boxes) m.set(id, pulls[id] ?? b);
    for (const f of placement.frames) m.set(f.id, { x: f.x, y: f.y, w: f.w, h: f.h, shape: 'card' });
    for (const it of placement.items) m.set(`item:${it.owner}|${it.key}`, { x: it.x, y: it.y, w: 0, h: 0, shape: 'card' });
    return m;
  }, [placement, pulls]);
  const targetBox = useCallback((id: string) => target.get(id), [target]);
  // A thing that opens grows out of what opened it: a state from its screen, the box of an action from its dot.
  const origin = useCallback(
    (id: string) => {
      const o = id.startsWith('item:') ? id.slice(5, id.indexOf('|')) : (placement.owner.get(id) ?? (id.startsWith('action:') ? id.slice(7) : undefined));
      const b = o ? base(o) : undefined;
      return b && (id.startsWith('stack:') ? { ...b, h: b.h + LABEL_H } : b);
    },
    [placement, base],
  );
  const [draggingNode, setDraggingNode] = useState(false);
  const drawn = useTween(target, origin, draggingNode);
  // Before the ease starts, a new thing is where it grows from.
  const boxOf = useCallback((id: string) => drawn.get(id) ?? (target.has(id) ? (origin(id) ?? target.get(id)) : undefined), [drawn, target, origin]);
  // Zones and surfaces are areas around their places: their frames follow the places as they move, open and close.
  const around = (ids: string[]) => {
    const all = ids
      .flatMap((id) => [boxOf(id), ...placement.frames.filter((f) => placement.owner.get(f.id) === id).map((f) => boxOf(f.id))])
      .filter((x): x is Box => !!x)
      .map((x) => (x.shape === 'dot' ? { ...x, x: x.x - 8, y: x.y - 8, w: 16, h: 16 } : { ...x, h: x.h + LABEL_H }));
    if (!all.length) return null;
    const [x0, y0] = [Math.min(...all.map((x) => x.x)), Math.min(...all.map((x) => x.y))];
    return { x0, y0, x1: Math.max(...all.map((x) => x.x + x.w)), y1: Math.max(...all.map((x) => x.y + x.h)) };
  };
  const zoneRect = (z: (typeof view.zones)[number]) => {
    const r = around(view.nodes.filter((n) => !hidden.has(n.id) && (n.zone === z.id || byId.get(placement.owner.get(n.id) ?? '')?.zone === z.id)).map((n) => n.id));
    return r ? { ...z, x: r.x0 - 20, y: r.y0 - 42, w: r.x1 - r.x0 + 40, h: r.y1 - r.y0 + 54 } : z;
  };
  const bandMembers = (b: (typeof view.bands)[number]) =>
    view.nodes.filter((n) => n.box && n.box.y >= b.y - 1 && n.box.y <= b.y + b.height + 1 && !hidden.has(n.id)).map((n) => n.id);
  const surfaceRect = (b: (typeof view.bands)[number]) => {
    const r = around(bandMembers(b));
    return r ? { x: r.x0 - 40, y: r.y0 - 56, w: r.x1 - r.x0 + 80, h: r.y1 - r.y0 + 80 } : { x: PAD - 40, y: b.y - 56, w: view.width - PAD * 2 + 80, h: b.height + 80 };
  };
  // The zones step shows the zones of a surface and the places in no zone (brief, Navigation): a zone is an area with a
  // name there, and its places show one step closer. An arc to a place in a zone goes to the zone.
  const zoneBox = useCallback(
    (id: string): Box | undefined => {
      if (line || step !== 1) return undefined;
      const z = view.zones.find((x) => x.id === byId.get(id)?.zone);
      return z && { x: z.x, y: z.y, w: z.w, h: z.h, shape: 'card' };
    },
    [line, step, view, byId],
  );
  const shown = useMemo(
    () => view.nodes.filter((n) => (line ? n.id in line.boxes : placement.boxes.has(n.id) && (n.box || placement.owner.has(n.id)) && !hidden.has(n.id) && !zoneBox(n.id))),
    [view, line, hidden, placement, zoneBox],
  );
  const lanes = useMemo(() => arcLanes(view, arcs, open), [view, arcs, open]);
  const width = line ? line.width : view.width;
  const height = line ? line.height : view.height;

  // The canvas: a viewport that moves over the map.
  const viewport = useRef<HTMLDivElement>(null);
  /** The wheel moves the map: no transition, so the zoom follows the wheel. */
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const centreOf = useCallback(
    (s: MapSelection) => {
      if (s.kind === 'arc') {
        const a = view.arcs.find((x) => x.id === s.id);
        const [p, q] = [a?.from && targetBox(d(a.from)), a && targetBox(d(a.to))];
        if (p && q) return { x: (p.x + p.w / 2 + q.x + q.w / 2) / 2, y: (p.y + p.h / 2 + q.y + q.h / 2) / 2 };
        return null;
      }
      const b = targetBox(d(s.id));
      return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null;
    },
    [view, targetBox, d],
  );
  const shownSelection = useRef(selection);
  /** The person has selected something since the map opened: the map now follows the selection. */
  const followed = useRef(false);
  // A click selects, and the map centres on the selection. A flow fits the width of the screen.
  useEffect(() => {
    if (line) {
      const scale = Math.min(1, Math.max(MIN_SCALE, (size.w - 64) / width));
      setT({ scale, x: (size.w - width * scale) / 2, y: size.h / 2 - (height / 2) * scale });
      return;
    }
    const c = centreOf(selection);
    if (!c) return;
    // Centre on the selection, moved as little as it takes for the places the lantern lights to fit on the screen.
    const lit = mode === 'lantern' && selection.kind === 'node' ? [...hop.nodes].map((id) => targetBox(id)).filter((b): b is Box => !!b) : [];
    const centre = () =>
      setT((old) => {
        let { x, y } = c;
        if (lit.length) {
          const [x0, x1] = [Math.min(...lit.map((b) => b.x)) - 40, Math.max(...lit.map((b) => b.x + b.w)) + 40];
          const [y0, y1] = [Math.min(...lit.map((b) => b.y)) - 40, Math.max(...lit.map((b) => b.y + b.h + LABEL_H)) + 24];
          const hw = size.w / 2 / old.scale, up = (size.h / 2 - CONTROLS_H) / old.scale, down = size.h / 2 / old.scale;
          if (x1 - x0 <= 2 * hw) x = Math.min(Math.max(x, x1 - hw), x0 + hw);
          if (y1 - y0 <= up + down) y = Math.min(Math.max(y, y1 - down), y0 + up);
        }
        return { ...old, x: size.w / 2 - x * old.scale, y: size.h / 2 - y * old.scale };
      });
    // The whole map fits on the screen when it can at the zoom step it is at, so every place shows.
    const fitWhole = () => {
      const n = stepOf(t.scale);
      const scale = Math.min(STEP_SCALE[n], (size.w - 64) / width, (size.h - CONTROLS_H - 40) / height);
      if (scale < STEP_FLOOR[n]) return false;
      setT({ scale, x: (size.w - width * scale) / 2, y: CONTROLS_H + (size.h - CONTROLS_H - height * scale) / 2 });
      return true;
    };
    // After a new selection, wait out a double-click: if the map moved at once, the second click would miss the place.
    // A new size or view centres at once.
    // A map that fits on the screen opens whole, so every place shows; then it follows the selection.
    if (shownSelection.current === selection) {
      if (!((mode === 'whole' || !followed.current) && fitWhole())) centre();
      return;
    }
    shownSelection.current = selection;
    followed.current = true;
    const timer = setTimeout(centre, DOUBLE_CLICK_MS);
    return () => clearTimeout(timer);
    // Centre on a new selection only: opening a group or pulling a place does not move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, line, mode, size.w, size.h, width, height]);
  // The address keeps the place and the view, so a link opens the same map.
  useEffect(() => {
    if (!syncUrl) return;
    const url = new URL(window.location.href);
    url.searchParams.set(selection.kind, selection.id);
    url.searchParams.delete(selection.kind === 'node' ? 'arc' : 'node');
    if (mode === 'lantern') url.searchParams.delete('view');
    else url.searchParams.set('view', mode);
    window.history.replaceState(null, '', url);
  }, [selection, mode, syncUrl]);
  // / opens the search, unless the person types in a field.
  const searchKey = (e: KeyboardEvent | ReactKeyboardEvent) => {
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]');
    if (!typing && (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'))) {
      e.preventDefault();
      setSearch('');
    }
  };
  useEffect(() => {
    if (!shortcuts) return;
    window.addEventListener('keydown', searchKey);
    return () => window.removeEventListener('keydown', searchKey);
  }, [shortcuts]);
  // React Flow pans and zooms the map, and drags a place, a dot or an open group; a drag moves it on the map, with
  // all it holds (placement rule 3). A drag is not a click.
  const dragStart = useRef<{ id: string; x: number; y: number; m: { dx: number; dy: number } } | null>(null);
  const dragged = useRef(false);
  const onNodeDragStart = (_: unknown, node: FlowNode) => {
    const id = (node.data as { drag?: string }).drag;
    if (!id) return;
    dragStart.current = { id, x: node.position.x, y: node.position.y, m: moved[id] ?? { dx: 0, dy: 0 } };
  };
  const onNodeDrag = (_: unknown, node: FlowNode) => {
    const st = dragStart.current;
    if (!st) return;
    const [dx, dy] = [node.position.x - st.x, node.position.y - st.y];
    if (!dragged.current && Math.hypot(dx, dy) < 4) return;
    dragged.current = true;
    setDraggingNode(true);
    setMoved((m) => ({ ...m, [st.id]: { dx: st.m.dx + dx, dy: st.m.dy + dy } }));
  };
  const onNodeDragStop = () => {
    dragStart.current = null;
    setDraggingNode(false);
    // The click that ends the drag comes now, if at all: the next one is a click again.
    setTimeout(() => (dragged.current = false), 0);
  };
  // The click that ends a drag selects nothing.
  const onClickCapture = (e: ReactMouseEvent) => {
    if (!dragged.current) return;
    dragged.current = false;
    e.stopPropagation();
    e.preventDefault();
  };

  /** Select a place. When a move arc leads there from the pointer, the person walks: the pointer moves and the trail grows. */
  const choose = (id: string) => {
    setZoneFocus(null);
    setSelection({ kind: 'node', id });
    if (id !== pointer && byId.get(id)?.kind !== 'action' && walkPath(view, pointer, id, role, open)) setTrail((tr) => [...tr, id]);
  };
  /** Enter by a door: the pointer starts there, with a new trail. */
  const enter = (id: string) => {
    setMode('lantern');
    setSelection({ kind: 'node', id });
    setTrail([id]);
  };

  const toggleOpen = (id: string) => {
    // Closing a stack: the state selected in it is what its card stands for now; the screen itself resets it.
    const n = byId.get(id);
    if (n?.states.length && open.has(id) && selection.kind === 'node' && (selection.id === id || n.states.includes(selection.id))) {
      setFaces((f) => ({ ...f, [id]: selection.id }));
      setSelection({ kind: 'node', id });
    }
    setOpen((o) => {
      const next = new Set(o);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  /** Double-click: a dot or a stack opens in place; a place with no group opens its details. */
  const openNode = (n: PlacedNode) => (n.kind === 'action' || n.states.length ? toggleOpen(n.id) : setDetails({ kind: 'node', id: n.id }));
  /** Pick a state of a stack: its card shows it, with its arcs, and it is selected. */
  const pickFace = (screen: string, state: string) => {
    setFaces((f) => ({ ...f, [screen]: state }));
    choose(screen);
  };
  const locked = (a: AppMapGraphArc) => a.lock.length > 0 && !a.lock.includes(role);
  const selectedNode = selection.kind === 'node' ? d(selection.id) : null;
  const nodeTitle = (id: string) => byId.get(id)?.title ?? id;

  // Lines and their names.
  const lines: MapArc[] = [];
  const named: Array<{ arc: AppMapGraphArc; at: { x: number; y: number }; lit: boolean; text: string; points: Array<{ x: number; y: number }> }> = [];
  // An open group covers what is under it: its frame, its lines and its places draw above the rest of the map. An
  // action that leads from an open stack into it draws there too, so its dot shows inside the frame.
  const inStack = (id: string) => placement.owner.has(id) || (open.has(id) && !!byId.get(id)?.states.length);
  const openAct = (id: string) => open.has(id) && byId.get(id)?.kind === 'action' && placement.boxes.get(id)?.shape === 'card';
  const inGroup = (id: string) =>
    inStack(id) ||
    openAct(id) ||
    (byId.get(id)?.kind === 'action' &&
      view.arcs.some((a) => a.from === id && inStack(a.to)) &&
      view.arcs.some((a) => a.to === id && !!a.from && inStack(d(a.from))));
  const cardBoxes = shown.filter((n) => n.kind !== 'action').map((n) => ({ id: n.id, b: boxOf(n.id)! })).filter((c) => !!c.b);
  const toZones = new Set<string>();
  for (const a of arcs) {
    const [zf, zt] = [zoneBox(d(a.from!)), zoneBox(d(a.to))];
    if (zf || zt) {
      // At the zones step: one line from a place to a zone, or between two zones; none inside a zone.
      const key = [zf ? byId.get(d(a.from!))!.zone : d(a.from!), zt ? byId.get(d(a.to))!.zone : d(a.to)].join('>');
      if ((zf && zt && zf.x === zt.x && zf.y === zt.y) || toZones.has(key)) continue;
      toZones.add(key);
    }
    const [from, to] = [zf ?? boxOf(d(a.from!)), zt ?? boxOf(d(a.to))];
    if (!from || !to) continue;
    const points = overCards(arcPoints(from, to, lanes.get(a.id) ?? 0), cardBoxes.filter((c) => c.id !== d(a.from!) && c.id !== d(a.to)).map((c) => c.b));
    // The lantern keeps every arc in its place, dark, as it keeps the places: a click changes only what is lit. Inside
    // an open stack, the ways between the screen, its actions and its states stay lit: the group is what you opened.
    const lit = !light || light.arcs.has(a.id) || (inGroup(d(a.from!)) && inGroup(d(a.to)));
    const own = (selectedNode !== null && d(a.from!) === selectedNode) || (selection.kind === 'arc' && selection.id === a.id);
    const target = byId.get(d(a.to));
    lines.push({
      id: a.id,
      points,
      vertical: isVertical(points),
      width: a.menu ? 1.2 : arcWidth(a.weight),
      tone: locked(a) || a.menu ? 'faint' : a.error ? 'crit' : own && mode === 'lantern' ? 'accent' : 'ink',
      dash: locked(a) || a.error ? 'dashed' : a.kind === 'side-effect' ? 'dotted' : 'solid',
      lit,
      arrow: target?.kind !== 'action' || openAct(target.id),
      label: a.name ? `${a.name}: to ${target?.title ?? a.to}` : `to ${target?.title ?? a.to}`,
    });
    const showName = a.name && (flowId || (mode === 'lantern' && lit) || (selection.kind === 'arc' && selection.id === a.id));
    if (showName) named.push({ arc: a, at: nameAt(a, points, from, to), lit, text: a.name!, points });
  }
  // A menu is on every screen that has it, so its arcs would join everything to everything. The map draws it once: a
  // rail with an item for each place it leads to, and a mark on each of those places. The main menu of a surface is
  // on the top edge of the surface, where the navigation is in the app; a smaller one (tabs) is over its places.
  const menus =
    line || step < 2
      ? []
      : view.bands.flatMap((b) => {
          const members = new Set(bandMembers(b));
          const groups = menuGroups(view.arcs.filter((a) => a.menu && a.from && members.has(d(a.from)) && members.has(d(a.to))).map((a) => ({ from: d(a.from!), to: d(a.to) })));
          const r = surfaceRect(b);
          return groups
            .map((g, k) => {
              const items = shown
                .filter((n) => g.includes(n.id))
                .map((n) => ({ id: n.id, title: n.title, box: boxOf(n.id) }))
                .filter((i): i is { id: string; title: string; box: Box } => !!i.box)
                .sort((p, q) => p.box.x - q.box.x || p.box.y - q.box.y);
              const [x0, x1, y0] = [Math.min(...items.map((i) => i.box.x)), Math.max(...items.map((i) => i.box.x + i.box.w)), Math.min(...items.map((i) => i.box.y))];
              return { key: `${b.surface}:${k}`, title: k === 0 ? b.title : items.map((i) => i.title).join(', '), at: k === 0 ? { x: r.x + r.w / 2, y: r.y } : { x: (x0 + x1) / 2, y: y0 - 24 }, items };
            })
            .filter((m) => m.items.length > 1);
        });
  const inMenu = new Set(menus.flatMap((m) => m.items.map((i) => i.id)));
  // The selected place has the menu: its items are a way on, so the rail lights them, with no line.
  const menuFrom = new Set(selectedNode ? view.arcs.filter((a) => a.menu && a.from && d(a.from) === selectedNode).map((a) => d(a.to)) : []);
  // A place whose arcs a view or a layer hides is still joined to the map: a faint stub says so, with how many.
  const hiddenStubs: Array<{ id: string; at: { x: number; y: number }; count: number }> = [];
  if (!line && step >= 2) {
    const drawnIds = new Set(lines.map((l) => l.id));
    const ends = (a: AppMapGraphArc) => [d(a.from!), d(a.to)];
    for (const n of shown) {
      if (n.kind === 'action' || zoneBox(n.id)) continue;
      // A menu arc is told by the menu rail of its surface, not by a stub.
      const mine = view.arcs.filter((a) => a.from && a.kind !== 'door' && !(a.menu && inMenu.has(d(a.to))) && ends(a).includes(n.id) && ends(a)[0] !== ends(a)[1]);
      if (!mine.length || mine.some((a) => drawnIds.has(a.id))) continue;
      const b = boxOf(n.id);
      if (!b) continue;
      const p = { x: b.x + b.w, y: b.y + b.h / 2 };
      lines.push({ id: `hidden:${n.id}`, points: [p, { x: p.x + 30, y: p.y }], width: 1, tone: 'faint', dash: 'dotted', arrow: false, label: `${mine.length} arcs hidden by the view or the layers` });
      hiddenStubs.push({ id: n.id, at: { x: p.x + 34, y: p.y }, count: mine.length });
    }
  }
  // A step with no way to the next in the map: the flow shows the gap.
  if (flowId) {
    for (const [i, s] of view.flows.find((f) => f.id === flowId)!.segments.entries()) {
      if (s.arcs) continue;
      const [p, q] = [boxOf(s.from), boxOf(s.to)];
      if (p && q) lines.push({ id: `gap:${i}`, points: arcPoints(p, q), width: 1.2, tone: 'faint', dash: 'dashed', arrow: false, label: 'No arc in the map' });
    }
  }

  // Open actions: their modules and data, in the box that took the place of the dot. They show with the technical
  // switch off too. Their places are the eased ones.
  const groups = [...new Set(placement.items.map((i) => i.owner))].map((id) => ({
    id,
    items: placement.items
      .filter((i) => i.owner === id)
      .map((i) => {
        const b = boxOf(`item:${id}|${i.key}`);
        return b ? { ...i, x: b.x, y: b.y } : i;
      }),
  }));
  // The technical layer follows what is lit, and no more.
  const tech = useMemo(() => {
    if (!layers.technical) return null;
    const ids = flowId ? view.flows.find((f) => f.id === flowId)!.steps : [...hop.nodes];
    const side = techSideOf(view, ids);
    return { side, ...techLayout(view, side, boxOf) };
  }, [layers.technical, flowId, view, hop, boxOf]);
  const techItems = [...(tech?.items ?? []), ...groups.flatMap((g) => g.items.map((i) => ({ ...i, key: `${g.id}|${i.key}` })))];
  const itemBox = (items: TechItem[], key: string) => {
    const i = items.find((x) => x.key === key);
    return i && techBox(i);
  };
  if (tech) {
    for (const l of tech.side.links) {
      const [p, q] = [boxOf(d(l.node)), itemBox(tech.items, `module:${l.module}`)];
      if (p && q)
        lines.push({
          id: `link:${l.node}>${l.module}`,
          points: [
            { x: p.x + p.w / 2, y: q.y > p.y ? p.y + p.h : p.y },
            { x: q.x + q.w / 2, y: q.y > p.y ? q.y : q.y + q.h },
          ],
          width: 1,
          tone: 'faint',
          dash: 'dotted',
          arrow: false,
          vertical: true,
        });
    }
    for (const a of tech.side.arcs) {
      const [p, q] = [itemBox(tech.items, `module:${a.from}`), itemBox(tech.items, `module:${a.to}`) ?? itemBox(tech.items, `source:${a.to}`)];
      if (p && q)
        lines.push({ id: `tech:${a.from}>${a.to}`, ...TECH_LINE, ...techPoints(p, q), label: a.kinds.join(', ') });
    }
  }
  for (const g of groups) {
    const side = view.tech[g.id];
    for (const a of side?.arcs ?? []) {
      const [p, q] = [itemBox(g.items, `module:${a.from}`), itemBox(g.items, `module:${a.to}`) ?? itemBox(g.items, `source:${a.to}`)];
      if (p && q)
        lines.push({ id: `open:${g.id}:${a.from}>${a.to}`, ...TECH_LINE, ...techPoints(p, q), label: a.kinds.join(', ') });
    }
  }
  const labels = step >= 2 ? placeNames(named, shown.map((n) => ({ box: boxOf(n.id), lit: !light || light.nodes.has(n.id) }))) : [];

  // Copies: a place in no zone that leads into the focused zone, or that the zone leads to, drawn again at its edge.
  // It stays one node: a click on a copy selects the place (brief, Surfaces and zones).
  const copies: Array<{ id: string; box: Box }> = [];
  const zoneFrame = zoneFocusData && zoneRect(zoneFocusData);
  if (zoneFrame && zoneLight && step >= 2 && !line) {
    const near = (side: 'in' | 'out') =>
      [
        ...new Set(
          arcs
            .filter((a) => !a.menu && (side === 'in' ? zoneLight.nodes.has(d(a.to)) : zoneLight.nodes.has(d(a.from!))))
            .map((a) => d(side === 'in' ? a.from! : a.to)),
        ),
      ]
        .filter((id) => !zoneLight.nodes.has(id) && byId.get(id)?.box?.shape === 'card' && !byId.get(id)?.zone)
        .sort();
    near('in').forEach((id, i) =>
      copies.push({ id, box: { x: zoneFrame.x - COPY_W - 28, y: zoneFrame.y + 36 + i * 96, w: COPY_W, h: Math.round(COPY_W * 0.62), shape: 'card' } }),
    );
    near('out')
      .filter((id) => !copies.some((c) => c.id === id))
      .forEach((id, i) =>
        copies.push({ id, box: { x: zoneFrame.x + zoneFrame.w + 28, y: zoneFrame.y + 36 + i * 96, w: COPY_W, h: Math.round(COPY_W * 0.62), shape: 'card' } }),
      );
    for (const c of copies) {
      for (const a of arcs.filter(
        (x) => !x.menu && ((d(x.from!) === c.id && zoneLight.nodes.has(d(x.to))) || (d(x.to) === c.id && zoneLight.nodes.has(d(x.from!)))),
      )) {
        const [p, q] = d(a.from!) === c.id ? [c.box, boxOf(d(a.to))] : [boxOf(d(a.from!)), c.box];
        if (p && q)
          lines.push({
            id: `copy:${c.id}:${a.id}`,
            points: arcPoints(p, q),
            width: arcWidth(a.weight),
            tone: a.error ? 'crit' : 'ink',
            dash: a.error ? 'dashed' : 'solid',
          });
      }
    }
  }

  /** Zoom to a step, centred on a point of the map (default: the selection, or the whole map from far). */
  const zoomTo = (n: number, at?: { x: number; y: number }) => {
    // Far: the whole map fits, and the scale stays under the step of the zones, so the step reads as far.
    const scale = n === 0 ? Math.max(MIN_SCALE, Math.min(STEP_SCALE[0] + 0.08, (size.w - 64) / width, (size.h - 80) / height)) : STEP_SCALE[n];
    const c = at ?? (n === 0 ? { x: width / 2, y: height / 2 } : (centreOf(selection) ?? { x: width / 2, y: height / 2 }));
    setT({ scale, x: size.w / 2 - c.x * scale, y: size.h / 2 - c.y * scale });
  };
  const groupLine = (l: MapArc) =>
    l.id.startsWith('open:') ||
    (() => {
      const a = view.arcs.find((x) => x.id === l.id);
      return !!a && (inGroup(a.to) || inGroup(a.from ?? ''));
    })();
  const topLines = lines.filter(groupLine);
  const baseLines = lines.filter((l) => !groupLine(l));

  // A dark place under a pulled one hides while the pull lasts, so the two do not show one over the other.
  const underPull = (id: string) => {
    const b = boxOf(id);
    if (!b || !light || light.nodes.has(id) || pulls[id]) return false;
    return Object.values(pulls).some((p) => p.x < b.x + b.w && b.x < p.x + p.w && p.y < b.y + b.h + LABEL_H && b.y < p.y + p.h + LABEL_H);
  };
  const doorOf = (id: string) => view.arcs.find((a) => a.kind === 'door' && a.to === id);
  const mainDoorItems = view.mainDoors.map((id) => ({ id, label: byId.get(id)?.title ?? id, meta: byId.get(id)?.address }));
  const roleTitle = view.roles.find((r) => r.id === role)?.title ?? role;

  // The map on React Flow: each place, dot and open group is a node that a person can drag; the areas, the lines and
  // the names are layers, one node each over the whole map, that let the hand through except on their own controls.
  const layer = (id: string, z: number, el: ReactNode): FlowNode => ({
    id,
    type: 'el',
    position: { x: 0, y: 0 },
    width,
    height,
    zIndex: z,
    draggable: false,
    className: 'appmap-layer',
    data: { el },
  });
  const flowNodes: FlowNode[] = [
    layer(
      'layer:back',
      0,
      <div data-map-world {...stylex.props(s.layerBox(width, height))}>
          {/* A surface is an area around its places, at every zoom: plain far out, subtle close up. */}
          {!line &&
            view.bands.map((b) => (
              <MapFrame
                key={`surface:${b.surface}`}
                variant="surface"
                label={b.title}
                labelSize={step <= 1 ? FAR_LABEL / t.scale : undefined}
                xstyle={step >= 2 && s.surfaceSubtle}
                {...(() => {
                  const r = surfaceRect(b);
                  return { x: r.x, y: r.y, width: r.w, height: r.h };
                })()}
                onSelect={step <= 1 ? () => zoomTo(1, { x: view.width / 2, y: b.y + b.height / 2 }) : undefined}
              />
            ))}
          {!line &&
            step > 0 &&
            view.zones.map(zoneRect).map((z) => (
              <MapFrame
                key={`zone:${z.id}`}
                variant="zone"
                label={step === 1 ? `${z.title} · ${view.nodes.filter((n) => n.zone === z.id && n.box).length} places` : z.title}
                labelSize={step === 1 ? FAR_LABEL / t.scale : undefined}
                x={z.x}
                y={z.y}
                width={z.w}
                height={z.h}
                selected={zoneFocus === z.id}
                lit={!light || zoneFocus === z.id || step < 2 || [...light.nodes].some((id) => byId.get(id)?.zone === z.id)}
                onSelect={() => {
                  setZoneFocus(zoneFocus === z.id ? null : z.id);
                  if (step < 2) zoomTo(2, { x: z.x + z.w / 2, y: z.y + z.h / 2 });
                }}
              />
            ))}
          {tech?.lanes.map((l) => (
            <MapFrame key={l.label} variant="lane" label={l.label} x={l.x} y={l.y} width={l.w} height={1} />
          ))}
          <MapArcs
            width={width}
            height={height}
            arcs={step === 0 ? [] : baseLines}
            onSelect={(id) => view.arcs.some((a) => a.id === id) && setSelection({ kind: 'arc', id })}
            onOpen={(id) => view.arcs.some((a) => a.id === id) && setDetails({ kind: 'arc', id })}
          />
      </div>,
    ),
  ];
  // Open groups: their frames, which a person drags to move the group.
  for (const f of placement.frames) {
    const b = boxOf(f.id) ?? { x: f.x, y: f.y, w: f.w, h: f.h, shape: 'card' as const };
    const id = f.id.slice(f.id.indexOf(':') + 1);
    const isAction = f.id.startsWith('action:');
    flowNodes.push({
      id: `frame:${f.id}`,
      type: 'el',
      position: { x: b.x, y: b.y },
      width: b.w,
      height: b.h,
      zIndex: isAction ? 3 : 2,
      data: {
        drag: id,
        el: (
          <MapFrame
            variant="group"
            label={f.label}
            note={f.note}
            x={0}
            y={0}
            width={b.w}
            height={b.h}
            selected={isAction && selection.kind === 'node' && selection.id === id}
            drag={id}
            onSelect={() => (isAction ? choose(id) : setSelection({ kind: 'node', id }))}
            onClose={() => toggleOpen(id)}
            hideClose
          />
        ),
      },
    });
  }
  flowNodes.push(
    layer(
      'layer:top',
      4,
      <MapArcs
        width={width}
        height={height}
        arcs={topLines}
        onSelect={(id) => view.arcs.some((a) => a.id === id) && setSelection({ kind: 'arc', id })}
        onOpen={(id) => view.arcs.some((a) => a.id === id) && setDetails({ kind: 'arc', id })}
      />,
    ),
  );
  for (const n of shown) {
    if (!(step > 0 || view.mainDoors.includes(n.id)) || underPull(n.id)) continue;
    const b = boxOf(n.id);
    if (!b) continue;
    const top = inGroup(n.id);
    const lit = !light || light.nodes.has(n.id) || top;
    const selected = selection.kind === 'node' && d(selection.id) === n.id;
    const label = `${KIND_WORD[n.kind]} ${n.title}${n.error ? ', error' : ''}${n.states.length ? `, ${n.states.length + 1} states` : ''}`;
    const door = doorOf(n.id);
    if (n.kind === 'action') {
      if (openAct(n.id)) continue;
      flowNodes.push({
        id: `place:${n.id}`,
        type: 'el',
        position: { x: b.x - DOT_R, y: b.y - DOT_R },
        width: DOT_R * 2,
        height: DOT_R * 2,
        zIndex: top ? 5 : 1,
        data: {
          drag: n.id,
          el: <ActionDot x={DOT_R} y={DOT_R} lit={lit} selected={selected} clock={!!door?.schedule} label={label} onSelect={() => choose(n.id)} onOpen={() => toggleOpen(n.id)} drag={n.id} />,
        },
      });
      continue;
    }
    // A stack card stands for the state picked inside it: its name, and its arcs.
    const face = !open.has(n.id) && faces[n.id] && faces[n.id] !== n.id ? byId.get(faces[n.id]) : undefined;
    flowNodes.push({
      id: `place:${n.id}`,
      type: 'el',
      position: { x: b.x, y: b.y },
      width: CARD_W,
      height: CARD_H + LABEL_H,
      zIndex: top ? 5 : 1,
      data: {
        drag: n.id,
        el: (
          <AppMapNode
            kind={n.kind}
            title={n.title}
            meta={face ? `state · ${face.title}` : metaOf(n)}
            error={face ? face.error : n.error}
            wireframe={n.wireframe}
            x={0}
            y={0}
            width={CARD_W}
            lit={lit}
            selected={selected}
            door={door ? { locked: door.lock.length > 0, main: door.main, singleUse: door.singleUse, clock: !!door.schedule } : null}
            stack={n.states.length && !open.has(n.id) ? n.states.length + 1 : undefined}
            pointer={n.id === d(pointer) && !line ? <MapPointer role={roleTitle} /> : undefined}
            label={label}
            data-node={n.id}
            data-drag={n.id}
            data-pulled={pulls[n.id] ? 'true' : undefined}
            onSelect={() => choose(n.id)}
            onOpen={() => openNode(n)}
            onDetails={() => setDetails({ kind: 'node', id: n.id })}
          />
        ),
      },
    });
  }
  flowNodes.push(
    layer(
      'layer:front',
      6,
      <>
          {placement.frames.map((f) => {
            const b = boxOf(f.id) ?? { x: f.x, y: f.y, w: f.w, h: f.h };
            const id = f.id.slice(f.id.indexOf(':') + 1);
            return <FrameClose key={`close:${f.id}`} x={b.x + b.w - 30} y={b.y - 11} label={`Close ${byId.get(id)?.title ?? id}`} onClose={() => toggleOpen(id)} />;
          })}
          {copies.map((c) => {
            const n = byId.get(c.id)!;
            return (
              <AppMapNode
                key={`copy:${c.id}`}
                kind={n.kind === 'action' ? 'screen' : n.kind}
                title={n.title}
                wireframe={n.wireframe}
                x={c.box.x}
                y={c.box.y}
                width={COPY_W}
                copy
                selected={selection.kind === 'node' && d(selection.id) === c.id}
                label={`${KIND_WORD[n.kind]} ${n.title}, a copy`}
                data-copy-of={c.id}
                onSelect={() => choose(c.id)}
              />
            );
          })}
          {menus.map((m) => (
            <nav key={`menu:${m.key}`} aria-label={`Menu of ${m.title}`} data-menu={m.key} {...stylex.props(s.at(m.at.x, m.at.y), s.rail)}>
              <span aria-hidden title={`The menu of ${m.title}: it is on its screens`}>
                ≡
              </span>
              {m.items.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  aria-pressed={selection.kind === 'node' && d(selection.id) === i.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    choose(i.id);
                  }}
                  {...stylex.props(s.railTab, shared.focusRing, !!light && !light.nodes.has(i.id) && !menuFrom.has(i.id) && s.railTabDark, selection.kind === 'node' && d(selection.id) === i.id && s.railTabSelected)}
                >
                  {i.title}
                </button>
              ))}
            </nav>
          ))}
          {menus.flatMap((m) =>
            m.items.map((i) => (
              <span key={`mark:${m.key}:${i.id}`} data-menu-item={i.id} title={`In the menu of ${m.title}`} {...stylex.props(s.at(i.box.x + i.box.w / 2, i.box.y), s.menuMark)}>
                ≡
              </span>
            )),
          )}
          {hiddenStubs.map((h) => (
            <Text key={`hidden:${h.id}`} variant="small" tone="faint" as="span" title={`${h.count} arcs hidden by the view or the layers`} xstyle={[s.at(h.at.x, h.at.y - 9), s.stubCount]}>
              +{h.count}
            </Text>
          ))}
          {techItems.map((i) => (
            <TechBox
              key={i.key}
              tag={i.tag}
              title={i.title}
              what={i.what}
              x={i.x}
              y={i.y}
              label={`${i.tag === 'module' ? 'Module' : i.tag === 'ours' ? 'Data source' : 'Third-party service'} ${i.title}`}
            />
          ))}
          {labels.map(({ arc, at, lit }) => (
            <ArcLabel
              key={arc.id}
              name={arc.name}
              control={arc.control}
              x={at.x}
              y={at.y}
              inputs={arc.inputs}
              locked={locked(arc)}
              error={arc.error}
              sideEffect={arc.kind === 'side-effect'}
              lit={lit}
              selected={selection.kind === 'arc' && selection.id === arc.id}
              label={`${arc.name}: from ${nodeTitle(d(arc.from!))} to ${nodeTitle(arc.to)}${locked(arc) ? ', locked' : ''}`}
              onSelect={() => setSelection({ kind: 'arc', id: arc.id })}
              onOpen={() => setDetails({ kind: 'arc', id: arc.id })}
              onDetails={() => setDetails({ kind: 'arc', id: arc.id })}
            />
          ))}
      </>,
    ),
  );

  return (
    <div onKeyDown={shortcuts ? undefined : searchKey} {...sx([s.root, rootHeight !== undefined && s.height(rootHeight), xstyle], className, style)}>
      <div {...stylex.props(s.controls, s.noSelect)}>
        <MapControlBar>
          <ViewSelector value={mode} flows={view.flows} onChange={setMode} />
          <MapMenu label="Main doors" trigger="Doors" sections={[{ heading: 'Main doors', items: mainDoorItems }]} onChange={enter} />
          <LayersControl
            layers={[
              { id: 'errors', label: 'Errors', on: layers.errors, sample: <Sample look="dashed" /> },
              { id: 'sideEffects', label: 'Side effects', on: layers.sideEffects, sample: <Sample look="dotted" /> },
              { id: 'menu', label: 'Menu arcs', on: layers.menu, sample: <Sample look="thin" /> },
              { id: 'technical', label: 'Technical', on: layers.technical, sample: <InlineCode>{'</>'}</InlineCode> },
            ]}
            onToggle={(id) => setLayers((l) => ({ ...l, [id]: !l[id as keyof typeof l] }))}
            roles={view.roles}
            role={role}
            onRole={setRole}
          />
          {!line && <ZoomSteps step={step} steps={STEPS} onChange={(n) => zoomTo(n)} />}
          <MapButton shortcut="/" onClick={() => setSearch('')}>
            Search
          </MapButton>
        </MapControlBar>
      </div>
      <div ref={viewport} onClickCapture={onClickCapture} {...stylex.props(s.viewport, s.noSelect)}>
        {/* React Flow is the application: it takes the name of the map. */}
        <ReactFlow
          aria-label={label}
          aria-roledescription="map"
          data-view={mode}
          className={`appmap-flow${moving || draggingNode ? ' appmap-moving' : ''}`}
          nodes={flowNodes}
          nodeTypes={NODE_TYPES}
          viewport={{ x: t.x, y: t.y, zoom: t.scale }}
          onViewportChange={(v) => setT({ x: v.x, y: v.y, scale: v.zoom })}
          onMoveStart={(e) => e && setMoving(true)}
          onMoveEnd={() => setMoving(false)}
          onNodeDragStart={onNodeDragStart}
          onNodeDrag={onNodeDrag}
          onNodeDragStop={onNodeDragStop}
          minZoom={MIN_SCALE}
          maxZoom={MAX_SCALE}
          nodeDragThreshold={4}
          zoomOnDoubleClick={false}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable={false}
          selectionOnDrag={false}
          deleteKeyCode={null}
          multiSelectionKeyCode={null}
          selectionKeyCode={null}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1.2} color={colors.gridDot} />
        </ReactFlow>
      </div>

      {trail.length > 1 && !line && (
        <nav aria-label="Trail" {...stylex.props(s.trail, s.noSelect)}>
          <Text variant="label" as="span">
            Trail
          </Text>
          {trail.map((id, i) => (
            <span key={`${id}-${i}`} {...stylex.props(s.crumb)}>
              {i > 0 && (
                <Text variant="small" tone="faint" as="span">
                  ›
                </Text>
              )}
              <Button
                size="sm"
                variant={i === trail.length - 1 ? 'secondary' : 'ghost'}
                onClick={() => {
                  setTrail(trail.slice(0, i + 1));
                  setSelection({ kind: 'node', id });
                }}
              >
                {nodeTitle(id)}
              </Button>
            </span>
          ))}
        </nav>
      )}

      <p aria-live="polite" {...stylex.props(shared.visuallyHidden)}>
        {light ? `${light.nodes.size} places lit. You are on ${nodeTitle(pointer)}.` : mode === 'whole' ? 'The whole map is lit.' : `Flow ${flowId}.`}
      </p>

      <Details view={view} hrefs={hrefs} target={details} onClose={() => setDetails(null)} role={role} />

      <BareModal open={search !== null} onClose={() => setSearch(null)} aria-label="Search the map">
        <CommandPalette
          query={search ?? ''}
          onQueryChange={setSearch}
          onClose={() => setSearch(null)}
          onSelect={(value) => {
            setSearch(null);
            const i = value.indexOf(':');
            const [kind, id] = [value.slice(0, i), value.slice(i + 1)];
            if (kind === 'flow') setMode(`flow:${id}`);
            else if (kind === 'door') enter(id);
            else {
              setMode((m) => (m.startsWith('flow:') ? 'lantern' : m));
              const screen = byId.get(id)?.screen;
              if (screen) pickFace(screen, id);
              else choose(id);
              // From far, a place found by name comes into view at the step of the screens.
              const b = step < 2 ? boxOf(d(id)) : undefined;
              if (b) zoomTo(2, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
            }
          }}
        >
          <CommandInput placeholder="Find a place, a flow or a door…" autoFocus />
          <CommandList>
            <CommandEmpty />
            <CommandGroup label="Places">
              {view.nodes
                .filter((n) => matches(`${n.title} ${n.id}`, search ?? ''))
                .slice(0, 30)
                .map((n) => (
                  <CommandItem key={n.id} value={`node:${n.id}`} icon={n.kind === 'action' ? '•' : n.kind === 'message' ? '✉' : '▭'} meta={KIND_WORD[n.kind]}>
                    {n.title}
                  </CommandItem>
                ))}
            </CommandGroup>
            <CommandGroup label="Flows">
              {view.flows
                .filter((f) => matches(f.title, search ?? ''))
                .map((f) => (
                  <CommandItem key={f.id} value={`flow:${f.id}`} icon="→">
                    {f.title}
                  </CommandItem>
                ))}
            </CommandGroup>
            <CommandGroup label="Doors">
              {view.arcs
                .filter((a) => a.kind === 'door' && matches(`${a.address ?? a.schedule ?? ''} ${nodeTitle(a.to)}`, search ?? ''))
                .slice(0, 20)
                .map((a) => (
                  <CommandItem key={a.id} value={`door:${a.to}`} icon="⌂" meta={nodeTitle(a.to)}>
                    {a.address ?? a.schedule ?? nodeTitle(a.to)}
                  </CommandItem>
                ))}
            </CommandGroup>
          </CommandList>
        </CommandPalette>
      </BareModal>
    </div>
  );
}

/** The details of a place or an arc. What the details show is not decided yet (brief): these are the facts the map has. */
function Details({ view, hrefs, target, onClose, role }: { view: AppMapView; hrefs?: AppMapProps['hrefs']; target: MapSelection | null; onClose: () => void; role: string }) {
  const title = (id: string) => view.nodes.find((n) => n.id === id)?.title ?? id;
  const roleTitle = (id: string) => view.roles.find((r) => r.id === id)?.title ?? id;
  let heading = '';
  let kind = '';
  let picture: ReactNode = null;
  const items: KeyValueItem[] = [];
  if (target?.kind === 'node') {
    const n = view.nodes.find((x) => x.id === target.id);
    const info = view.details[target.id];
    if (n) {
      heading = n.title;
      kind = KIND_WORD[n.kind];
      // The screen itself: its screenshot when the map has one, else its wireframe, large.
      picture =
        n.picture && hrefs?.picture ? (
          <img src={hrefs.picture(n.picture)} alt={`Screenshot of ${n.title}`} {...stylex.props(s.picture)} />
        ) : n.kind !== 'action' ? (
          <span {...stylex.props(s.pictureWrap)}>
            <PlacePicture kind={n.kind === 'state' ? 'screen' : n.kind} wireframe={n.wireframe ?? view.nodes.find((x) => x.id === n.screen)?.wireframe} error={n.error} />
            <Text variant="small" tone="muted">
              No screenshot yet: <InlineCode>picture:</InlineCode> on its node adds one.
            </Text>
          </span>
        ) : null;
      if (n.what) items.push({ term: 'What', value: n.what });
      items.push({
        term: 'Address',
        value: n.address ? <InlineCode>{n.address}</InlineCode> : n.kind === 'state' ? `None: a state is reached by walking from ${title(n.screen!)}.` : 'None',
      });
      items.push({ term: 'Roles', value: n.roles.length ? n.roles.map(roleTitle).join(', ') : 'Everyone' });
      items.push({ term: 'Kind', value: n.error ? 'Error: it shows a failure' : 'Good' });
      if (n.states.length) items.push({ term: 'States', value: [n.title, ...n.states.map(title)].join(' · ') });
      if (n.owner) items.push({ term: 'Owner', value: n.owner });
      if (info?.entry.length)
        items.push({
          term: 'Code',
          value: (
            <span {...stylex.props(s.wrap(4))}>
              {info.entry.map((e) => (
                <InlineCode key={e}>{e}</InlineCode>
              ))}
            </span>
          ),
        });
      if (info?.modules.length)
        items.push({
          term: 'Modules',
          value: (
            <span {...stylex.props(s.wrap(8))}>
              {info.modules.map((m) => (
                hrefs?.module ? (
                  <TextLink key={m.id} href={hrefs.module(m.id)}>
                    {m.title}
                  </TextLink>
                ) : (
                  <span key={m.id}>{m.title}</span>
                )
              ))}
            </span>
          ),
        });
      if (info?.feature) {
        items.push({ term: 'Feature', value: hrefs?.feature ? <TextLink href={hrefs.feature(info.feature.id)}>{info.feature.title} →</TextLink> : info.feature.title });
        items.push({ term: 'Control', value: info.feature.control });
      }
    }
  } else if (target?.kind === 'arc') {
    const a = view.arcs.find((x) => x.id === target.id);
    if (a) {
      heading = a.name ?? `To ${title(a.to)}`;
      kind = a.kind === 'side-effect' ? 'Side effect' : 'Arc';
      items.push({ term: 'From', value: a.from ? title(a.from) : 'Outside the map' });
      items.push({ term: 'To', value: title(a.to) });
      items.push({ term: 'Control', value: a.control ? `${a.control}${a.weight ? `, weight ${a.weight}` : ''}` : 'None: the system starts it' });
      if (a.inputs.length) items.push({ term: 'Needs', value: a.inputs.join(', ') });
      items.push({
        term: 'Lock',
        value: a.lock.length ? `${a.lock.map(roleTitle).join(', ')}${a.lock.includes(role) ? '' : ` (locked for ${roleTitle(role)})`}` : 'Open to every role',
      });
      if (a.error) items.push({ term: 'Kind', value: 'Error arc: it lands on an error' });
      if (a.menu) items.push({ term: 'Menu', value: 'Yes: hidden most of the time' });
    }
  }
  return (
    <Modal open={target !== null && heading !== ''} onClose={onClose} size={picture ? 'lg' : 'md'}>
      <ModalHeader>
        <ModalTitle>{heading}</ModalTitle>
        <ModalDescription>{kind}</ModalDescription>
      </ModalHeader>
      <ModalBody>
        {picture}
        <KeyValue items={items} />
      </ModalBody>
    </Modal>
  );
}
