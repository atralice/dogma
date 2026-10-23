import * as stylex from '@stylexjs/stylex';
import { Background, BackgroundVariant, ReactFlow, type Node as FlowNode, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './appMap.css';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { Button } from '../Button/Button.js';
import { colors, shadows } from '../../tokens/tokens.stylex.js';
import { CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandPalette, matches } from '../CommandPalette/CommandPalette.js';
import { KeyValue, type KeyValueItem } from '../KeyValue/KeyValue.js';
import { BareModal, Modal, ModalBody, ModalDescription, ModalHeader, ModalTitle } from '../Modal/Modal.js';
import { InlineCode } from '../CodeBlock/CodeBlock.js';
import { Text, TextLink } from '../Text/Text.js';
import { AppMapNode, PlacePicture } from './AppMapNode.js';
import { arcPoints, isVertical, type Box } from './geometry.js';
import type { Point } from '../Map/Map.js';
import { ArcLabel, MapArcs, arcPath, arcWidth, pointAlong, type MapArc } from './MapArcs.js';
import { LayersControl, MapButton, MapControlBar, MapMenu, ViewSelector, ZoomSteps } from './MapControls.js';
import { ActionDot, FrameClose, MapFrame, MapPointer, MapTile } from './MapPieces.js';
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
  stayActions,
  walkLayout,
  walkWays,
  flowStepAt,
  lastFlowStep,
  type WalkStep,
  checkWays,
  doorChecks,
  type WalkWay,
  type AppMapGraphArc,
  type AppMapView,
  type GroupFrame,
  type MapLayers,
  type MapSelection,
  type PlacedNode,
} from './model.js';

// The app map (docs/design/APP_MAP.md): the places of the app and the ways between them. It opens at a main door,
// in the lantern: the selected place, its arcs and the places they reach are lit; the rest keeps its place, dark.
// The trail keeps the places that you selected, to go back to one. Double-click opens a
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
  /** Keep the selection and the view in the address, so a link opens the same map. One map on the page only. */
  syncUrl?: boolean;
  /** / and ⌘K open the search from anywhere on the page. Off: only while the map has the focus. */
  shortcuts?: boolean;
  /** Links in the details. Without them, the details name the feature with no link. */
  hrefs?: { feature?: (id: string) => string; picture?: (path: string) => string };
}

const KIND_WORD = { screen: 'Screen', state: 'State', message: 'Message', 'third-party': 'Third-party page', cli: 'CLI', action: 'Action' } as const;
const MIN_SCALE = 0.1;
const NO_GROUPS: ReadonlySet<string> = new Set();
/** Zoom shows what a thing is made of, in four steps (brief, Navigation). The scale picks the step. */
const STEPS = ['Surfaces', 'Zones', 'Screens', 'Inside a screen'];
/** Far, the zones move this far right, in px of the map: the names of the places in no zone need the room. */
const FAR_ROOM = 240;
// Each way, with its name, only close to the largest zoom.
const STEP_SCALE = [0.2, 0.45, 0.9, 1.45];
const stepOf = (scale: number) => (scale < 0.3 ? 0 : scale < 0.62 ? 1 : scale < 1.3 ? 2 : 3);
/** The smallest scale of each step: below it, `stepOf` reads the step before. */
const STEP_FLOOR = [MIN_SCALE, 0.3, 0.62, 1.3];
/**
 * What the lines of each step join (docs/design/APP_MAP.md, Zoom): the zones and the places in no zone; the zones, or
 * a place and the zone of another; two places, one line for all the ways between them; and inside a screen each way,
 * with its name, its lane and the menus.
 */
const DETAIL = [
  { ends: 'block', ways: false },
  { ends: 'zone', ways: false },
  { ends: 'place', ways: false },
  { ends: 'place', ways: true },
] as const;
const COPY_W = 96;
/** How long the map waits after a click before it centres: the time of a double-click. */
const DOUBLE_CLICK_MS = 260;
/** The size on the screen of the names of surfaces and zones when the map is far: the map scales them up. */
const FAR_LABEL = 12;
/** The height the floating controls take at the top of the map. */
const CONTROLS_H = 56;
const MAX_SCALE = 1.6;
/** A step of a walk: the pointer goes along its arcs, and the camera with it, in this time. */
const WALK_MS = 700;
/** On a walk the camera reads the places: it zooms in to this scale at least. */
const WALK_SCALE = 0.85;
const easeInOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let probe: SVGPathElement | null = null;
/** A point at `k` (0 to 1) along lines as the map draws them: on the curve, not on the straight line between points. */
function alongLines(paths: ReadonlyArray<{ points: readonly Point[]; vertical?: boolean }>, k: number): Point {
  if (typeof document !== 'undefined' && !probe) probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const measured = paths.map((p) => {
    if (!probe?.getTotalLength) return { p, len: Math.hypot(p.points[p.points.length - 1].x - p.points[0].x, p.points[p.points.length - 1].y - p.points[0].y), d: '' };
    const d = arcPath(p.points, p.vertical).d;
    probe.setAttribute('d', d);
    return { p, len: probe.getTotalLength(), d };
  });
  let left = measured.reduce((n, m) => n + m.len, 0) * k;
  for (const m of measured) {
    if (left <= m.len || m === measured[measured.length - 1]) {
      const f = m.len ? Math.min(1, left / m.len) : 1;
      if (!probe?.getTotalLength || !m.d) return pointAlong(m.p.points, f);
      probe.setAttribute('d', m.d);
      const q = probe.getPointAtLength(m.len * f);
      return { x: q.x, y: q.y };
    }
    left -= m.len;
  }
  return paths[paths.length - 1].points[paths[paths.length - 1].points.length - 1];
}
/**
 * The pointer on its way along the arcs of a step: it runs its own frames, so a step moves only the dot and not the
 * whole map. A hidden tab runs no frames: the step still ends.
 */
function Traveller({ paths, onDone }: { paths: ReadonlyArray<{ points: readonly Point[]; vertical?: boolean }>; onDone: () => void }) {
  const [k, setK] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const v = Math.min(1, (now - t0) / WALK_MS);
      setK(v);
      if (v < 1) raf = requestAnimationFrame(tick);
      else done.current();
    };
    raf = requestAnimationFrame(tick);
    const end = setTimeout(() => done.current(), WALK_MS + 150);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(end);
    };
  }, []);
  const at = alongLines(paths, easeInOut(k));
  return <span {...stylex.props(s.at(at.x, at.y), s.traveller)} />;
}

/** Where the closed check of a door sits: left of the door icon of the card. */
const checkDotAt = (card: Box): Box => ({ x: card.x - 34, y: card.y, w: 0, h: 0, shape: 'dot' });

/** The trail keeps the last places that you selected. */
const TRAIL_MAX = 8;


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

const appear = stylex.keyframes({ from: { opacity: 0, translate: '0 6px' }, to: { opacity: 1, translate: '0 0' } });

const s = stylex.create({
  // clip, not hidden: focus on a place near the edge would scroll a hidden box, and the map would jump.
  root: { position: 'relative', overflow: 'clip', minHeight: 320 },
  // The map is moved, clicked and double-clicked, not read as text: no text selection on it. The details can be.
  noSelect: { userSelect: 'none', WebkitUserSelect: 'none' },
  layerBox: (w: number, h: number) => ({ position: 'relative', width: w, height: h }),
  stubCount: { fontSize: 10, lineHeight: '18px', pointerEvents: 'auto', cursor: 'help' },
  // The chip of a closed tray: on the lower right corner of the card, clear of the arcs that leave from the middle.
  chip: {
    transform: 'translate(-50%, -50%)',
    pointerEvents: 'auto',
    cursor: 'pointer',
    paddingBlock: 1,
    paddingInline: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel,
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: '16px',
    whiteSpace: 'nowrap',
    transitionProperty: 'opacity',
    transitionDuration: '160ms',
  },
  chipDark: { opacity: 0.3 },
  // A row of a tray: its controls in their own look, then the action they run.
  trayRow: (width: number) => ({ width, display: 'flex', flexDirection: 'column', gap: 2, pointerEvents: 'none' }),
  trayLine: { display: 'flex', alignItems: 'center', gap: 6, height: 26 },
  inFlow: { position: 'relative', left: 0, top: 0, transform: 'none', pointerEvents: 'auto' },
  trayNote: { whiteSpace: 'nowrap', lineHeight: '18px', marginInlineStart: 4 },
  trayNeeds: { fontSize: 11, lineHeight: '15px', color: colors.inkMuted },
  // The icon on a menu line: the line is a menu, not a way that a control on the screen shows.
  menuIcon: {
    position: 'absolute',
    display: 'grid',
    placeItems: 'center',
    width: 16,
    height: 16,
    transform: 'translate(-50%, -50%)',
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    backgroundColor: colors.canvas,
    color: colors.inkMuted,
    fontSize: 10,
    lineHeight: 1,
    opacity: 0.6,
    pointerEvents: 'auto',
    cursor: 'help',
  },
  // The card under the pointer on a walk: the ways out of the place, and the flow's way first.
  fork: (scale: number) => ({
    position: 'absolute',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    width: 260,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel,
    boxShadow: shadows.overlay,
    pointerEvents: 'auto',
    transformOrigin: 'top left',
    transform: `scale(${scale})`,
  }),
  forkWay: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
    width: '100%',
    padding: '6px 10px',
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    backgroundColor: { default: colors.canvas, ':hover': colors.raised },
    color: colors.ink,
    font: 'inherit',
    fontSize: 13,
    textAlign: 'left',
    cursor: 'pointer',
  },
  forkWayFlow: { borderColor: colors.accent },
  forkWayError: { color: colors.crit },
  forkWayLocked: { opacity: 0.5, cursor: 'not-allowed' },
  forkTag: { flexShrink: 0, fontSize: 11, color: colors.inkMuted },
  forkIn: { animationName: { default: appear, '@media (prefers-reduced-motion: reduce)': 'none' }, animationDuration: '240ms', animationTimingFunction: 'ease-out' },
  forkKey: { fontSize: 10, color: colors.inkFaint, marginRight: 6, fontVariantNumeric: 'tabular-nums' },
  // The pointer on its way along an arc.
  traveller: {
    position: 'absolute',
    width: 14,
    height: 14,
    marginLeft: -7,
    marginTop: -7,
    borderRadius: 7,
    backgroundColor: colors.accent,
    outlineWidth: 4,
    outlineStyle: 'solid',
    outlineColor: colors.accentWash,
    pointerEvents: 'none',
  },
  walkHint: { fontSize: 11, color: colors.inkFaint, marginLeft: 6 },
  surfaceSubtle: { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: colors.line, borderWidth: 1 },
  picture: { display: 'block', width: '100%', maxHeight: '60vh', objectFit: 'cover', objectPosition: 'top', marginBottom: 16, borderRadius: 8, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line },
  pictureWrap: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 16 },
  height: (h: number | string) => ({ height: h }),
  controls: { position: 'absolute', left: 16, top: 12, right: 16, zIndex: 5 },
  // The map fills its box; React Flow draws the dot grid, moves the map and drags its places.
  viewport: { position: 'absolute', inset: 0, overflow: 'clip', backgroundColor: colors.canvas },
  at: (left: number, top: number) => ({ position: 'absolute', left, top }),
  trail: { position: 'absolute', left: 16, bottom: 16, zIndex: 5, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', maxWidth: 'calc(100% - 32px)' },
  crumb: { display: 'inline-flex', gap: 6, alignItems: 'center' },
  sample: { display: 'block', width: 40, height: 0, borderTopWidth: 2, borderTopStyle: 'solid', borderTopColor: 'currentColor' },
  dashed: { borderTopStyle: 'dashed' },
  dotted: { borderTopStyle: 'dotted' },
  thin: { borderTopWidth: 1, opacity: 0.6 },
});

/** One kind of React Flow node for the whole map: it draws what the map gives it. At module scope, so React Flow keeps it. */
const NODE_TYPES = { el: ({ data }: NodeProps) => <>{(data as { el: ReactNode }).el}</> };
/** The radius of an action dot. */
const DOT_R = 8;
/** A tray: room for its name, the height of a row, and the gap between the card and the tray. */
const TRAY_HEAD = 38;
const TRAY_ROW = 32;
const TRAY_GAP = 56;
/** About the width of a control in a tray, for the width of the tray: its name in a pill. */
const trayPillW = (a: AppMapGraphArc) => 24 + (a.name?.length ?? 8) * 6.8 + (a.lock.length ? 18 : 0);

/** A small picture of how the map draws a layer. */
const Sample = ({ look }: { look: 'dashed' | 'dotted' | 'thin' }) => <span {...stylex.props(s.sample, s[look])} />;

/**
 * The app map: one graph of the places of an app and the ways between them, with the lantern, the whole map and the
 * flows, the layers, one role at a time, the trail, groups that open in place and four zoom steps. The Map page and the gallery both draw a map with it.
 */
export function AppMap({
  view,
  height: rootHeight,
  label = 'App map',
  initialSelected,
  initialView,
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
  /** Open stacks and actions. A stack opens in place. */
  const [opened, setOpen] = useState<Set<string>>(() => new Set());
  const [selection, setSelection] = useState<MapSelection>({ kind: 'node', id: drawnWith(view, new Set(), first) });
  const [layers, setLayers] = useState<MapLayers>(DEFAULT_MAP_LAYERS);
  const [role, setRole] = useState(view.roles[0]?.id ?? '');
  // The trail holds places, never an action: opened at an action, it starts at the start of the map.
  const [trail, setTrail] = useState<string[]>(() => [drawnWith(view, new Set(), byId.get(first)?.kind === 'action' ? start : first)]);
  const [details, setDetails] = useState<MapSelection | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const [t, setT] = useState({ x: 0, y: 0, scale: STEP_SCALE[2] });
  const [size, setSize] = useState({ w: 1200, h: 720 });
  /** A zone that the person selected: its places are lit, with a copy of each place in no zone that leads in or out. */
  const [zoneFocus, setZoneFocus] = useState<string | null>(null);
  const flowId = mode.startsWith('flow:') ? mode.slice(5) : null;
  /** A walk of the flow: the places the pointer went through, each with the arcs it took there and its step of the flow. Only while a person walks. */
  // A walk that starts at a door with a check starts at the check (`door`: its action): the first fork is what it decides.
  const [walk, setWalk] = useState<WalkStep[] | null>(null);
  /** The pointer on its way: the arcs it goes along (none for a gap), from where to where, and how far (0 to 1). */
  const [travel, setTravel] = useState<{ arcs: string[]; from: string; to: string } | null>(null);
  /** On a walk the camera follows the pointer, until the person moves the map. */
  const [follow, setFollow] = useState(true);
  /** End the walk, and the pointer on its way with it. */
  const stopWalk = () => {
    setTravel(null);
    setWalk(null);
  };
  useEffect(stopWalk, [flowId]);
  // A flow shows each way, with its name.
  const step = flowId ? 3 : stepOf(t.scale);
  const detail = DETAIL[step];
  // The surfaces step shows the whole app, small: every group draws closed there, and opens again when you zoom in.
  const open = useMemo(() => (step === 0 ? NO_GROUPS : opened), [step, opened]);
  // A card shows its screenshot from the Screens step in: further out it is too small to read, and many cards would load.
  const cardPicture = (path?: string) => (step >= 2 && path && hrefs?.picture ? hrefs.picture(path) : undefined);
  // The state selected in a stack when it closes is the face of its card: closed, the card shows that state and its arcs.
  // The check of a door: the action it names runs before the place opens. Each door draws its own copy, closed as a dot
  // on the door; open, in the place of the card, with its outcomes.
  const checks = useMemo(() => doorChecks(view), [view]);
  const [checksOpened, setChecksOpen] = useState<Set<string>>(() => new Set());
  const checksOpen = step === 0 ? NO_GROUPS : checksOpened;
  const toggleCheck = (id: string) =>
    setChecksOpen((o) => {
      const next = new Set(o);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const [faces, setFaces] = useState<Record<string, string>>({});
  // Positions: the map's own, or a flow drawn as a line; then the states of open stacks.
  const line = useMemo(() => {
    const l = flowId ? flowLayout(view, flowId) : null;
    return l && walk ? walkLayout(view, l, walk) : l;
  }, [view, flowId, walk]);
  const flow = flowId ? view.flows.find((f) => f.id === flowId) : undefined;
  const walkAt = walk?.[walk.length - 1]?.id;
  /** The step of the flow the walk is at, or -1 on a detour. A flow can come back to a place: the step tells the visits apart. */
  const walkStep = walk?.[walk.length - 1]?.step ?? -1;
  const walked = useMemo(() => new Set(walk?.flatMap((w) => w.arcs) ?? []), [walk]);
  const walkDoor = walk?.[walk.length - 1]?.door;
  const ways = useMemo(
    () => (!flow || !walkAt ? [] : walkDoor ? checkWays(view, walkAt, walkDoor, role) : walkWays(view, flow, walkAt, role, walkStep)),
    [view, flow, walkAt, walkDoor, role, walkStep],
  );
  /** The step of the flow a way lands on, or none when it leaves the flow. */
  const stepOfWay = (w: WalkWay) => (w.flow ? walkStep + 1 : flow ? flowStepAt(flow.steps, w.to, lastFlowStep(walk)) : undefined);
  // The node that draws an id. In a flow, a state that is a step has its own place on the line.
  const d = useCallback((id: string) => (line && id in line.boxes ? id : drawnWith(view, open, id)), [line, view, open]);
  const base = useCallback((id: string): Box | undefined => (line ? line.boxes[id] : byId.get(id)?.box), [line, byId]);
  const hidden = useMemo(() => hiddenNodes(view, layers), [view, layers]);
  // An action that leaves the person where they are has no dot: the place that starts it holds it in a tray, closed as
  // a chip on the card. A chip opens it; inside a screen, the selected place opens its own; so does a selected arc into it.
  const stays = useMemo(() => stayActions(view.nodes, view.arcs), [view]);
  /** The rows of the tray of each place: an action, with the arcs that start it there. */
  const trayRows = useMemo(() => {
    const m = new Map<string, Array<{ action: string; arcs: AppMapGraphArc[] }>>();
    if (line) return m;
    for (const a of view.arcs) {
      if (!a.from || a.menu || !stays.has(a.to) || hidden.has(a.from)) continue;
      const rows = m.get(d(a.from)) ?? [];
      const row = rows.find((r) => r.action === a.to);
      if (row) row.arcs.push(a);
      else rows.push({ action: a.to, arcs: [a] });
      m.set(d(a.from), rows);
    }
    return m;
  }, [view, stays, hidden, d, line]);
  /** A tray the person opened or closed: it stays so, whatever the zoom. */
  const [trayPick, setTrayPick] = useState<Record<string, boolean>>({});
  const selArc = selection.kind === 'arc' ? view.arcs.find((a) => a.id === selection.id) : undefined;
  const trayAuto = (id: string) =>
    (step >= 3 && selection.kind === 'node' && d(selection.id) === id) || (!!selArc?.from && stays.has(selArc.to) && d(selArc.from) === id);
  const traysOpen = [...trayRows.keys()].filter((id) => trayPick[id] ?? trayAuto(id));
  const toggleTray = (id: string) => setTrayPick((p) => ({ ...p, [id]: !traysOpen.includes(id) }));
  /** Each open tray: its size and its rows, top to bottom. A selected arc in a row lists what it needs under it. */
  const trayKey = traysOpen.join('|') + (selArc ? `#${selArc.id}` : '');
  const trays = useMemo(() => {
    const m = new Map<string, { w: number; h: number; rows: Array<{ action: string; arcs: AppMapGraphArc[]; y: number; needs?: string }> }>();
    for (const id of trayKey.split('#')[0].split('|').filter(Boolean)) {
      let y = TRAY_HEAD, w = 260;
      const rows = (trayRows.get(id) ?? []).map((r) => {
        const pills = r.arcs.reduce((n, a) => n + trayPillW(a) + 6, 0);
        // The note after the controls: the action's name, and how many inputs it needs.
        const inputs = Math.max(0, ...r.arcs.map((a) => a.inputs.length));
        const note = `${byId.get(r.action)?.title ?? ''}${inputs ? ` · needs ${inputs}` : ''}`;
        w = Math.max(w, 16 + pills + 10 + note.length * 6.6 + 16);
        const sel = r.arcs.find((a) => a.id === selArc?.id && a.inputs.length);
        const row = { ...r, y, needs: sel ? `needs ${sel.inputs.join(', ')}` : undefined };
        y += TRAY_ROW;
        return row;
      });
      const width = Math.round(w);
      for (const r of rows) if (r.needs) {
        const extra = Math.ceil((r.needs.length * 6.2) / (width - 32)) * 15;
        for (const q of rows) if (q.y > r.y) q.y += extra;
        y += extra;
      }
      m.set(id, { w: width, h: y + 8, rows });
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trayKey, trayRows, byId]);
  /**
   * Where a person dragged places to, from where the map puts them. Each layout keeps its own: the map (the lantern
   * and the whole map share one shape) and each flow line. A place dragged on the map stays on its flow line.
   */
  const [movedBy, setMovedBy] = useState<Record<string, Record<string, { dx: number; dy: number }>>>({});
  const shape = flowId ? `flow:${flowId}` : 'map';
  const moved = useMemo(() => movedBy[shape] ?? {}, [movedBy, shape]);
  const setMoved = (f: (m: Record<string, { dx: number; dy: number }>) => Record<string, { dx: number; dy: number }>) =>
    setMovedBy((all) => ({ ...all, [shape]: f(all[shape] ?? {}) }));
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
    /** The open group a place or frame is part of. */
    const owner = new Map<string, string>();
    const makeRoom = (region: Box, keep: ReadonlySet<string>) => {
      const under = [...boxes].filter(([id, b]) => !keep.has(id) && !hidden.has(id) && b.x < region.x + region.w + 24 && b.x + b.w > region.x - 24 && b.y < region.y + region.h + 24 && b.y + b.h + LABEL_H > region.y - 24);
      if (!under.length) return;
      const from = Math.min(...under.map(([, b]) => b.x));
      const dx = region.x + region.w + 56 - from;
      shiftFrom(from, dx, keep);
      // The frames of groups that are open there move with their places.
      for (const f of frames) if (!keep.has(f.id) && !keep.has(f.id.slice(f.id.indexOf(':') + 1)) && f.x >= from - 1) f.x += dx;
    };
    /** An open action or check: its box and its frame, with room made for them. */
    const placeGroup = (key: string, g: ReturnType<typeof openAction>, frame: GroupFrame) => {
      boxes.set(key, g.box);
      frames.push(frame);
      makeRoom(g.box, new Set([key]));
    };
    // Stacks first, so an action inside a stack opens there; then left to right.
    const stackFirst = (id: string) => (byId.get(id)?.states.length ? 0 : 1);
    for (const id of [...open].sort((p, q) => stackFirst(p) - stackFirst(q) || (boxes.get(p)?.x ?? 0) - (boxes.get(q)?.x ?? 0))) {
      const n = byId.get(id);
      const b = boxes.get(id);
      if (!n || !b || hidden.has(id)) continue;
      if (n.states.length && b.shape === 'card') {
        // A flow line draws its steps only, not the states of a stack: a stack left open on the map stays shut there.
        if (line) continue;
        // The actions between the screen and its own states are inside the stack, level with the screen; an open
        // one takes its room there.
        const inStack = stackActions(view.nodes, view.arcs);
        const inner = view.nodes.filter((x) => inStack.get(x.id) === id).map((x) => x.id);
        let after = -Infinity;
        for (const [k, x] of inner.entries()) {
          owner.set(x, id);
          const at: Box = { x: b.x + b.w + 150, y: b.y + b.h / 2 + k * 40, w: 0, h: 0, shape: 'dot' };
          if (open.has(x)) {
            const g = openAction(view, x, at);
            boxes.set(x, g.box);
            frames.push(g.frame);
            after = Math.max(after, g.box.x + g.box.w + 64);
          } else boxes.set(x, at);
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
        placeGroup(id, g, g.frame);
      }
    }
    // An open tray: right of its card, which keeps its place; what it would cover moves right.
    for (const [id, tr] of trays) {
      const b = boxes.get(id);
      if (!b || b.shape !== 'card' || hidden.has(id)) continue;
      const key = `tray:${id}`;
      const box: Box = { x: b.x + b.w + TRAY_GAP, y: b.y - 4, w: tr.w, h: tr.h, shape: 'card' };
      boxes.set(key, box);
      owner.set(key, id);
      frames.push({ id: key, label: '↻ Stays on this screen', x: box.x, y: box.y, w: box.w, h: box.h });
      makeRoom(box, new Set([id, key]));
    }
    // An open check: a copy of its action in the place of the card, which moves right to make room.
    for (const id of line ? [] : checksOpen) {
      const act = checks.get(id);
      const b = boxes.get(id);
      if (!act || !b || hidden.has(id)) continue;
      const g = openAction(view, act, { x: b.x + 12, y: b.y + b.h / 2, w: 0, h: 0, shape: 'dot' });
      const key = `check:${id}`;
      owner.set(key, id);
      // The box says what the check does.
      placeGroup(key, g, { ...g.frame, id: key, label: `Check · ${byId.get(act)?.title ?? act}` });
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
    frames.sort((p, q) => Number(!p.id.startsWith('stack:')) - Number(!q.id.startsWith('stack:')));
    return { boxes, frames, owner };
  }, [view, base, line, hidden, open, byId, moved, checks, checksOpen, trays]);

  const arcs = useMemo<AppMapGraphArc[]>(() => {
    if (!flowId) return drawnArcs(view, layers, open, Object.fromEntries(Object.entries(faces).filter(([k]) => !open.has(k))));
    // A walk that starts at a check: its arc into the first place (the door opens) draws from the start.
    const door = walk?.[0]?.door;
    const opens = door ? view.arcs.filter((a) => a.from === door && a.to === walk![0].id).map((a) => a.id) : [];
    const ids = new Set([...flow!.segments.flatMap((s) => s.arcs ?? []), ...walked, ...opens]);
    return view.arcs.filter((a) => ids.has(a.id));
  }, [view, layers, flowId, flow, open, faces, walked, walk]);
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
  // What the map draws: the placement, eased from where things were (useTween). A selection moves no place.
  const target = useMemo(() => {
    const m = new Map<string, Box>();
    for (const [id, b] of placement.boxes) m.set(id, b);
    for (const f of placement.frames) m.set(f.id, { x: f.x, y: f.y, w: f.w, h: f.h, shape: 'card' });
    return m;
  }, [placement]);
  // A thing that opens grows out of what opened it: a state from its screen, the box of an action from its dot.
  // On a walk, a detour grows out of the place the pointer came from.
  const walkPrev = useMemo(() => {
    const m = new Map<string, string>();
    for (const [i, w] of (walk ?? []).entries()) {
      if (i === 0) continue;
      const act = w.arcs.length > 1 ? view.arcs.find((a) => a.id === w.arcs[0])?.to : undefined;
      for (const id of [w.id, act]) if (id && !m.has(id)) m.set(id, walk![i - 1].id);
    }
    return m;
  }, [walk, view]);
  const origin = useCallback(
    (id: string) => {
      const o = placement.owner.get(id) ?? (id.startsWith('action:') ? id.slice(7) : walkPrev.get(id));
      const b = o ? base(o) : undefined;
      return b && (id.startsWith('stack:') ? { ...b, h: b.h + LABEL_H } : b);
    },
    [placement, base, walkPrev],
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
    // Room over the places for the name: large when the map is far.
    const top = step === 1 ? Math.max(42, (FAR_LABEL / t.scale) * 2.1 + 10) : 42;
    // Far, the name wraps: the block is wide enough for its longest word.
    const named = step === 0 ? (Math.max(...z.title.split(/\s+/).map((w) => w.length)) * 0.72 + 2.4) * (FAR_LABEL / t.scale) : 0;
    return r ? { ...z, x: r.x0 - 20 + (step === 0 ? FAR_ROOM : 0), y: r.y0 - top, w: Math.max(r.x1 - r.x0 + 40, named), h: r.y1 - r.y0 + top + 12 } : z;
  };
  // A surface holds the places in its band.
  const surfaceRect = (b: (typeof view.bands)[number]) => {
    const r = around(view.nodes.filter((n) => n.box && n.box.y >= b.y - 1 && n.box.y <= b.y + b.height + 1 && !hidden.has(n.id)).map((n) => n.id));
    return r
      ? { x: r.x0 - 40, y: r.y0 - 56, width: r.x1 - r.x0 + 80 + (step === 0 ? FAR_ROOM : 0), height: r.y1 - r.y0 + 80 }
      : { x: PAD - 40, y: b.y - 56, width: view.width - PAD * 2 + 80, height: b.height + 80 };
  };
  // The zones step shows the zones of a surface by their names, large. Their places stay: a place that you can see at a
  // zoom does not go away at it.
  const shown = useMemo(
    () => view.nodes.filter((n) => (line ? n.id in line.boxes : placement.boxes.has(n.id) && (n.box || placement.owner.has(n.id)) && !hidden.has(n.id))),
    [view, line, hidden, placement],
  );
  const lanes = useMemo(() => arcLanes(view, arcs, open), [view, arcs, open]);
  const width = line ? line.width : view.width + (step === 0 ? FAR_ROOM : 0);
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
        const [p, q] = [a?.from && target.get(d(a.from)), a && target.get(d(a.to))];
        if (p && q) return { x: (p.x + p.w / 2 + q.x + q.w / 2) / 2, y: (p.y + p.h / 2 + q.y + q.h / 2) / 2 };
        return null;
      }
      const b = target.get(d(s.id));
      return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null;
    },
    [view, target, d],
  );
  const shownSelection = useRef(selection);
  /** The person has selected something since the map opened: the map now follows the selection. */
  const followed = useRef(false);
  // A click selects. The map moves only to bring a selection that is off the screen on it (search, the trail, a link):
  // a click on a place that you can see moves nothing. A flow fits the width of the screen.
  useEffect(() => {
    // A walk has its own camera.
    if (walk) return;
    if (line) {
      const scale = Math.min(1, Math.max(MIN_SCALE, (size.w - 64) / width));
      setT({ scale, x: (size.w - width * scale) / 2, y: size.h / 2 - (height / 2) * scale });
      return;
    }
    const c = centreOf(selection);
    if (!c) return;
    const sel = selection.kind === 'node' ? target.get(d(selection.id)) : undefined;
    const centre = () =>
      setT((old) => {
        const b = sel ?? { x: c.x, y: c.y, w: 0, h: 0 };
        const [x0, y0] = [old.x + b.x * old.scale, old.y + b.y * old.scale];
        // The card of the ways under the pointer is part of what must show.
        const fork = selection.kind === 'node' && selection.id === walkAt ? 60 + 40 * Math.max(1, ways.length) : 0;
        const [x1, y1] = [old.x + (b.x + b.w) * old.scale, old.y + (b.y + b.h + (sel ? LABEL_H : 0)) * old.scale + fork];
        // Clear of the controls on top and of the trail or the walk at the bottom.
        const [left, top, right, bottom] = [24, CONTROLS_H + 24, size.w - 24, size.h - 64];
        if (x0 >= left && x1 <= right && y0 >= top && y1 <= bottom) return old;
        // Partly on the screen: moved as little as it takes. Off the screen: centred.
        if (x1 < 0 || x0 > size.w || y1 < CONTROLS_H || y0 > size.h) return { ...old, x: size.w / 2 - c.x * old.scale, y: size.h / 2 - c.y * old.scale };
        const dx = x0 < left ? left - x0 : x1 > right ? Math.max(right - x1, left - x0) : 0;
        const dy = y0 < top ? top - y0 : y1 > bottom ? Math.max(bottom - y1, top - y0) : 0;
        return { ...old, x: old.x + dx, y: old.y + dy };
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
    // Centre on a new selection only: opening a group does not move the map.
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

  /** Select a place. It joins the trail, the places that you selected, to go back to one. */
  const choose = (id: string) => {
    setZoneFocus(null);
    setSelection({ kind: 'node', id });
    if (byId.get(id)?.kind !== 'action') setTrail((tr) => (tr[tr.length - 1] === id ? tr : [...tr, id].slice(-TRAIL_MAX)));
  };
  /** Walk a way: the pointer goes where it lands, and the map shows it. */
  const walkTo = (w: WalkWay) => {
    if (walkAt && !reduceMotion()) setTravel({ arcs: w.arcs, from: walkDoor ?? walkAt, to: w.to });
    const step = stepOfWay(w);
    setWalk((p) => [...(p ?? []), { id: w.to, arcs: w.arcs, step }]);
    setSelection({ kind: 'node', id: w.to });
  };
  const walkBack = (i: number) => {
    if (!walk) return;
    setTravel(null);
    setWalk(walk.slice(0, i + 1));
    setSelection({ kind: 'node', id: walk[i].id });
  };
  const walkStart = () => {
    if (!flow) return;
    setFollow(true);
    setTravel(null);
    // A first place with a check: the walk starts at the check, before step 0; the door opens onto step 0.
    const door = checks.get(flow.steps[0]);
    setWalk([door ? { id: flow.steps[0], arcs: [], door } : { id: flow.steps[0], arcs: [], step: 0 }]);
    setSelection({ kind: 'node', id: flow.steps[0] });
  };
  // The camera of a walk: it goes with the pointer, at a scale to read, the pointer left of the centre and its card under it.
  useEffect(() => {
    if (!walk || !follow || !walkAt) return;
    const b = target.get(walkAt);
    if (!b) return;
    setT((old) => {
      const scale = Math.max(old.scale, WALK_SCALE);
      return { scale, x: size.w * 0.38 - (b.x + b.w / 2) * scale, y: CONTROLS_H + (size.h - CONTROLS_H) * 0.32 - (b.y + b.h / 2) * scale };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walkAt, walk?.length, follow, size.w, size.h]);
  // The keys of a walk: → or Enter takes the way of the flow, 1 to 9 a way, ← goes back, Escape stops. One listener for
  // the walk; it calls the handler of the last render.
  const walkKey = useRef<(e: KeyboardEvent) => void>(() => {});
  walkKey.current = (e: KeyboardEvent) => {
    if (!walk) return;
    const el = e.target instanceof HTMLElement ? e.target : null;
    if (el?.closest('input, textarea, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return;
    // An open dialog (the details, the search) has the keys: the walk under it does not move, and Escape closes the
    // dialog only. A key that something else already took is not the walk's either.
    if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const canTake = ways.filter((w) => !w.locked);
    if (e.key === 'ArrowRight' || (e.key === 'Enter' && !el?.closest('button'))) {
      const w = canTake.find((x) => x.flow) ?? (canTake.length === 1 ? canTake[0] : undefined);
      if (w) {
        e.preventDefault();
        walkTo(w);
      }
    } else if (/^[1-9]$/.test(e.key)) {
      const w = ways[Number(e.key) - 1];
      if (w && !w.locked) {
        e.preventDefault();
        walkTo(w);
      }
    } else if (e.key === 'ArrowLeft') {
      if (walk.length > 1) {
        e.preventDefault();
        walkBack(walk.length - 2);
      }
    } else if (e.key === 'Escape') stopWalk();
  };
  const walking = !!walk;
  useEffect(() => {
    if (!walking) return;
    const onKey = (e: KeyboardEvent) => walkKey.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [walking]);
  /** Enter by a door: a new trail starts there. */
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
  // The two ends of the line of an arc at this step (DETAIL).
  const endsOf = (a: AppMapGraphArc): [string, string] => {
    const [p, q] = [d(a.from!), d(a.to)];
    if (detail.ends === 'place') return [p, q];
    if (detail.ends === 'block') {
      // Far, an action has no dot: its line starts at the place that runs it.
      const lift = (id: string) => (byId.get(id)?.kind === 'action' ? d(view.arcs.find((x) => x.to === id && x.from)?.from ?? id) : id);
      const block = (id: string) => (byId.get(lift(id))?.zone ? `zone:${byId.get(lift(id))!.zone}` : lift(id));
      return [block(p), block(q)];
    }
    const [zp, zq] = [byId.get(p)?.zone, byId.get(q)?.zone];
    return zp === zq ? [p, q] : [zp ? `zone:${zp}` : p, zq ? `zone:${zq}` : q];
  };
  const isGroup = (end: string) => end.startsWith('surface:') || end.startsWith('zone:');
  const endBox = (end: string): Box | undefined => {
    const band = view.bands.find((b) => `surface:${b.surface}` === end);
    if (band) {
      const r = surfaceRect(band);
      return { x: r.x, y: r.y, w: r.width, h: r.height, shape: 'card' };
    }
    const zone = view.zones.find((z) => `zone:${z.id}` === end);
    if (zone) {
      const r = zoneRect(zone);
      return { x: r.x, y: r.y, w: r.w, h: r.h, shape: 'card' };
    }
    return boxOf(end);
  };
  const endTitle = (end: string) =>
    view.bands.find((b) => `surface:${b.surface}` === end)?.title ?? view.zones.find((z) => `zone:${z.id}` === end)?.title ?? nodeTitle(end);
  // One line for all the ways between its two ends, in both directions. Inside a screen, each way is its own line.
  const bundles = new Map<string, AppMapGraphArc[]>();
  for (const a of arcs) {
    if (a.menu && !detail.ways) continue;
    const [p, q] = endsOf(a);
    if (p === q && (isGroup(p) || step === 0)) continue;
    const key = detail.ways ? a.id : [p, q].sort().join('|');
    bundles.set(key, [...(bundles.get(key) ?? []), a]);
  }
  /** The arcs that a line draws: an arc in a bundle is not hidden. */
  const drawnWays = new Set([...bundles.values()].flat().map((a) => a.id));
  for (const ways of bundles.values()) {
    // The line looks like its plainest way: one that the role can take and that does not fail.
    const a = ways.find((x) => !locked(x) && !x.error) ?? ways[0];
    const [p, q] = endsOf(a);
    const many = ways.length > 1;
    /** Ways in both directions: the line has no arrow. */
    const both = ways.some((x) => endsOf(x)[0] !== p);
    const grouped = isGroup(p) || isGroup(q);
    // A link in a message goes in through the check of the door (brief, rule 8): to its dot, or to its open box.
    const through = !line && !grouped && step >= 2 && a.via && checks.get(q) === a.via ? q : undefined;
    const card = endBox(q);
    const checkAt: Box | undefined =
      through && card ? (checksOpen.has(through) ? boxOf(`check:${through}`) : checkDotAt(card)) : undefined;
    const [from, to] = [endBox(p), checkAt ?? card];
    if (!from || !to) continue;
    const route = arcPoints(from, to, detail.ways ? (lanes.get(a.id) ?? 0) : 0);
    // A line between groups goes over the places in them: it does not go round them.
    const points = grouped ? route : overCards(route, cardBoxes.filter((c) => c.id !== p && c.id !== q).map((c) => c.b));
    // The lantern keeps every arc in its place, dark, as it keeps the places: a click changes only what is lit. Inside
    // an open stack, the ways between the screen, its actions and its states stay lit: the group is what you opened.
    const lit = !light || ways.some((x) => light.arcs.has(x.id)) || (inGroup(d(a.from!)) && inGroup(d(a.to)));
    const own = (selectedNode !== null && ways.some((x) => d(x.from!) === selectedNode)) || (selection.kind === 'arc' && ways.some((x) => x.id === selection.id));
    const target = byId.get(q);
    lines.push({
      id: a.id,
      points,
      vertical: isVertical(points),
      // A line between groups is as wide as the ways it holds are many. Far, every line is thin and quiet, in px of the screen.
      width: step === 0 ? 1.2 / t.scale : grouped ? Math.min(8, 1.5 + Math.sqrt(ways.length)) : Math.max(...ways.map((x) => (x.menu ? 1.2 : arcWidth(x.weight)))),
      tone: step === 0 ? (own && mode === 'lantern' ? 'accent' : 'faint') : locked(a) || a.menu ? 'faint' : a.error ? 'crit' : (own && mode === 'lantern') || walked.has(a.id) ? 'accent' : 'ink',
      dash: step === 0 ? 'solid' : locked(a) || a.error ? 'dashed' : a.kind === 'side-effect' ? 'dotted' : 'solid',
      lit,
      arrow: step > 0 && !both && (grouped || target?.kind !== 'action' || openAct(q)),
      label: both
        ? `${ways.length} ways between ${endTitle(p)} and ${endTitle(q)}`
        : many
          ? `${ways.length} ways to ${endTitle(q)}`
          : a.name
            ? `${a.name}: to ${endTitle(q)}`
            : `to ${endTitle(q)}`,
    });
    const showName = detail.ways && a.name && (flowId || (mode === 'lantern' && lit) || (selection.kind === 'arc' && selection.id === a.id));
    if (showName) named.push({ arc: a, at: nameAt(a, points, from, to), lit, text: a.name!, points });
  }
  // An open tray: a line from the card into it, and a dotted line back, as Back on sheet 3: the person stays.
  for (const id of trays.keys()) {
    const [cb, tb] = [boxOf(id), boxOf(`tray:${id}`)];
    if (!cb || !tb || cb.shape !== 'card') continue;
    const lit = !light || light.nodes.has(id);
    const tone = selArc?.from && d(selArc.from) === id && stays.has(selArc.to) ? 'accent' : 'ink';
    lines.push({ id: `trayin:${id}`, points: [{ x: cb.x + cb.w, y: cb.y + cb.h * 0.3 }, { x: tb.x, y: tb.y + 20 }], width: 2, tone, lit, label: `Into the tray of ${nodeTitle(id)}` });
    lines.push({ id: `trayback:${id}`, points: [{ x: tb.x, y: tb.y + tb.h - 14 }, { x: cb.x + cb.w, y: cb.y + cb.h * 0.75 }], width: 2, tone, dash: 'dotted', lit, label: `Back to ${nodeTitle(id)}: the person stays` });
  }
  // The checks of doors. Closed: a dot with a short line into the door. Open: a line to the place (the door opens) and
  // one to each place the check sends a person to instead.
  const closedChecks: Array<{ id: string; act: string; at: Point; lit: boolean }> = [];
  const walkCheck = walk?.[0]?.door;
  if (line && walkCheck && !view.arcs.some((a) => a.from === walkCheck && a.to === walk![0].id)) {
    const [p, q] = [boxOf(walkCheck), boxOf(walk![0].id)];
    if (p && q) lines.push({ id: `checkdoor:${walk![0].id}`, points: arcPoints(p, q), width: 2, tone: 'ink', arrow: true, label: 'The door opens' });
  }
  if (!line && step >= 2) {
    for (const n of shown) {
      const act = checks.get(n.id);
      const b = boxOf(n.id);
      if (!act || !b || b.shape !== 'card') continue;
      const lit = !light || light.nodes.has(n.id);
      const cb = checksOpen.has(n.id) ? boxOf(`check:${n.id}`) : undefined;
      if (!cb) {
        closedChecks.push({ id: n.id, act, at: checkDotAt(b), lit });
        lines.push({ id: `checkdoor:${n.id}`, points: [{ x: b.x - 26, y: b.y }, { x: b.x - 13, y: b.y }], width: 1.5, tone: 'ink', lit, arrow: true, label: `Through ${nodeTitle(act)}` });
        continue;
      }
      // Each outcome is its own arc, by the place it lands on: a state of the card itself (No access) is one too, in
      // a lane of its own beside the door that opens.
      const outs = view.arcs.filter((a) => a.from === act && a.kind === 'move');
      const ends = new Map<string, { error: boolean; name?: string; arc?: AppMapGraphArc }>([[n.id, { error: false, name: 'The door opens' }]]);
      for (const a of outs) if (!ends.has(a.to)) ends.set(a.to, { error: a.error, name: a.name, arc: a });
      const lanesOf = new Map<string, number>();
      for (const [target, e] of ends) {
        const to = d(target);
        const tb = boxOf(to);
        if (!tb || hidden.has(target)) continue;
        const lane = lanesOf.get(to) ?? 0;
        lanesOf.set(to, lane + 1);
        const points = overCards(arcPoints(cb, tb, lane), cardBoxes.filter((c) => c.id !== to && c.id !== n.id).map((c) => c.b));
        lines.push({
          id: `check:${n.id}>${target}`,
          points,
          vertical: isVertical(points),
          width: 2,
          tone: e.error ? 'crit' : 'ink',
          dash: e.error ? 'dashed' : 'solid',
          label: `${e.name ?? nodeTitle(act)}: to ${nodeTitle(target)}`,
        });
        // On the check of a door, an outcome is never locked: the check is what decides where a person goes.
        if (e.arc?.name) named.push({ arc: { ...e.arc, lock: [] }, at: nameAt(e.arc, points, cb, tb), lit: true, text: e.arc.name, points });
      }
    }
  }
  // A menu joins places with a faint line, one for the pair, with the menu icon on it, never with its arcs. A menu is on
  // most screens, so the map draws only the lines from the selected place, and one line for a place that has no other
  // line, so that it does not look alone. The menu layer shows or hides them.
  const menuLinks: Array<{ id: string; ends: [string, string]; at: { x: number; y: number }; names: string[]; shut: boolean }> = [];
  const linked = new Set<string>();
  if (!line && detail.ways && layers.menu) {
    const shownIds = new Set(shown.map((n) => n.id));
    const joined = new Set(lines.map((l) => l.id));
    // Two places that a drawn arc joins already need no menu line.
    const joinedPairs = new Set(view.arcs.filter((x) => !x.menu && joined.has(x.id) && x.from).map((x) => [d(x.from!), d(x.to)].sort().join('|')));
    const pairs = new Map<string, AppMapGraphArc[]>();
    for (const a of view.arcs) {
      if (!a.menu || !a.from) continue;
      const [p, q] = [d(a.from), d(a.to)];
      if (p === q || !shownIds.has(p) || !shownIds.has(q)) continue;
      const key = [p, q].sort().join('|');
      if (joinedPairs.has(key)) continue;
      pairs.set(key, [...(pairs.get(key) ?? []), a]);
    }
    const has = new Set(view.arcs.filter((x) => !x.menu && joined.has(x.id) && x.from).flatMap((x) => [d(x.from!), d(x.to)]));
    // Where the menus of the selected place lead. Not the menus that lead to it: with a menu on every screen, that is all of them.
    const keep = new Set([...pairs].filter(([, as]) => as.some((a) => d(a.from!) === selectedNode)).map(([k]) => k));
    for (const n of shown) {
      if (has.has(n.id) || [...keep].some((k) => k.split('|').includes(n.id))) continue;
      const b = boxOf(n.id);
      const near = [...pairs.keys()]
        .filter((k) => k.split('|').includes(n.id))
        .map((k) => ({ k, o: boxOf(k.split('|').find((x) => x !== n.id)!) }))
        .filter((x) => b && x.o)
        .sort((x, y) => Math.hypot(x.o!.x - b!.x, x.o!.y - b!.y) - Math.hypot(y.o!.x - b!.x, y.o!.y - b!.y))[0];
      if (near) keep.add(near.k);
    }
    for (const [key, as] of pairs) {
      if (!keep.has(key)) continue;
      const [p, q] = key.split('|') as [string, string];
      const [bp, bq] = [boxOf(p), boxOf(q)];
      if (!bp || !bq) continue;
      // Drawn left to right, or top to bottom: the line has no direction.
      const [from, to] = bp.x < bq.x || (bp.x === bq.x && bp.y < bq.y) ? [bp, bq] : [bq, bp];
      const points = overCards(arcPoints(from, to), cardBoxes.filter((c) => c.id !== p && c.id !== q).map((c) => c.b));
      // A menu line looks the same lit or not: it says that two places are joined, never which way to go.
      const id = `menu:${key}`;
      // Locked for the role, as a locked arc is: dashed. The way in is locked; the way back out of it need not be.
      const shut = as.some(locked);
      lines.push({ id, points, vertical: isVertical(points), width: 1, tone: 'menu', dash: shut ? 'dashed' : 'solid', arrow: false, label: `Menu: ${nodeTitle(p)} and ${nodeTitle(q)}` });
      menuLinks.push({ id, ends: [p, q], at: pointAlong(points, 0.5), names: [...new Set(as.map((a) => `${nodeTitle(d(a.from!))} → ${a.name ?? nodeTitle(a.to)}`))], shut });
      for (const a of as) linked.add(a.id);
    }
  }
  // A place whose arcs a view or a layer hides is still joined to the map: a faint stub says so, with how many.
  const hiddenStubs: Array<{ id: string; at: { x: number; y: number }; count: number }> = [];
  if (!line && step >= 2) {
    const drawnIds = new Set([...lines.map((l) => l.id), ...drawnWays]);
    const ends = (a: AppMapGraphArc) => [d(a.from!), d(a.to)];
    for (const n of shown) {
      if (n.kind === 'action') continue;
      // A menu arc that a menu line tells is not hidden.
      // An arc into a tray is not hidden: the chip or the tray tells it. A menu arc is not hidden either where the step
      // draws no menu.
      const mine = view.arcs.filter((a) => a.from && a.kind !== 'door' && (detail.ways || !a.menu) && !linked.has(a.id) && !stays.has(a.to) && ends(a).includes(n.id) && ends(a)[0] !== ends(a)[1]);
      if (!mine.length || mine.some((a) => drawnIds.has(a.id)) || menuLinks.some((m) => m.ends.includes(n.id))) continue;
      const b = boxOf(n.id);
      if (!b) continue;
      const p = { x: b.x + b.w, y: b.y + b.h / 2 };
      lines.push({ id: `hidden:${n.id}`, points: [p, { x: p.x + 30, y: p.y }], width: 1, tone: 'faint', dash: 'dotted', arrow: false, label: `${mine.length} arcs hidden by the view or the layers` });
      hiddenStubs.push({ id: n.id, at: { x: p.x + 34, y: p.y }, count: mine.length });
    }
  }
  // A step with no way to the next in the map: the flow shows the gap.
  for (const [i, s] of (flow?.segments ?? []).entries()) {
    if (s.arcs) continue;
    const [p, q] = [boxOf(s.from), boxOf(s.to)];
    if (p && q) lines.push({ id: `gap:${i}`, points: arcPoints(p, q), width: 1.2, tone: 'faint', dash: 'dashed', arrow: false, label: 'No arc in the map' });
  }

  // An open tray is a place too: no name sits on it.
  const labels = detail.ways
    ? placeNames(named, [
        ...shown.map((n) => ({ box: boxOf(n.id), lit: !light || light.nodes.has(n.id) })),
        ...[...trays.keys()].map((id) => ({ box: boxOf(`tray:${id}`), lit: true })),
      ])
    : [];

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
    l.id.startsWith('open:') || l.id.startsWith('check:') || view.arcs.some((a) => a.id === l.id && (inGroup(a.to) || inGroup(a.from ?? '')));
  const topLines = lines.filter(groupLine);
  const baseLines = lines.filter((l) => !groupLine(l));

  const doorOf = (id: string) => view.arcs.find((a) => a.kind === 'door' && a.to === id);
  const mainDoorItems = view.mainDoors.map((id) => ({ id, label: byId.get(id)?.title ?? id, meta: byId.get(id)?.address }));

  // The map on React Flow: each place, dot and open group is a node that a person can drag; the areas, the lines and
  // the names are layers, one node each over the whole map, that let the hand through except on their own controls.
  // The lines draw in two layers: under the open groups and over them.
  const arcLayer = (arcs: MapArc[]) => (
    <MapArcs
      width={width}
      height={height}
      arcs={arcs}
      onSelect={(id) => view.arcs.some((a) => a.id === id) && setSelection({ kind: 'arc', id })}
      onOpen={(id) => view.arcs.some((a) => a.id === id) && setDetails({ kind: 'arc', id })}
    />
  );
  const layer = (id: string, z: number, el: ReactNode): FlowNode => ({
    id,
    type: 'el',
    position: { x: 0, y: 0 },
    width,
    height,
    zIndex: z,
    draggable: false,
    // nopan: React Flow adds it only to nodes that can be dragged. Without it, a press on a control of a layer (a way of
    // a walk, an arc name) starts a pan of the map, and a pan stops the camera of a walk. The layer itself lets the hand
    // through (appMap.css), so a drag on the map still pans.
    className: 'appmap-layer nopan',
    data: { el },
  });
  const flowNodes: FlowNode[] = [
    layer(
      'layer:back',
      0,
      <div {...stylex.props(s.layerBox(width, height))}>
          {/* A surface is an area around its places, at every zoom: plain far out, subtle close up. */}
          {!line &&
            view.bands.map((b) => (
              <MapFrame
                key={`surface:${b.surface}`}
                variant="surface"
                label={b.title}
                labelSize={step <= 1 ? FAR_LABEL / t.scale : undefined}
                xstyle={step >= 2 && s.surfaceSubtle}
                {...surfaceRect(b)}
                onSelect={step <= 1 ? () => zoomTo(1, { x: view.width / 2, y: b.y + b.height / 2 }) : undefined}
              />
            ))}
          {/* Far, the lines go under the zones: they show between the blocks. */}
          {step === 0 && arcLayer(baseLines)}
          {!line &&
            view.zones.map(zoneRect).map((z) => (
              <MapFrame
                key={`zone:${z.id}`}
                variant="zone"
                label={z.title}
                labelSize={step <= 1 ? FAR_LABEL / t.scale : undefined}
                wrap={step === 0}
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
          {step > 0 && arcLayer(baseLines)}
          {/* Far, a place in no zone is its name, as wide as the room right of it allows. A click zooms in to it. */}
          {step === 0 &&
            shown
              .filter((n) => !n.zone && n.kind !== 'action' && n.kind !== 'state')
              .map((n) => {
                const b = boxOf(n.id);
                if (!b) return null;
                const right = [
                  ...view.zones.map(zoneRect).map((z) => ({ x: z.x, y0: z.y, y1: z.y + z.h })),
                  ...shown.filter((m) => !m.zone && m.id !== n.id).map((m) => boxOf(m.id)).filter((m): m is Box => !!m).map((m) => ({ x: m.x, y0: m.y, y1: m.y + m.h })),
                ].filter((o) => o.x > b.x && o.y0 < b.y + b.h && o.y1 > b.y);
                const room = Math.min(width - b.x, ...right.map((o) => o.x - b.x)) - 24;
                return (
                  <MapTile
                    key={`place:${n.id}`}
                    label={n.title}
                    x={b.x}
                    y={b.y}
                    size={FAR_LABEL / t.scale}
                    maxWidth={room}
                    error={n.error}
                    selected={selectedNode === n.id}
                    data-node={n.id}
                    onSelect={() => {
                      choose(n.id);
                      zoomTo(2, { x: b.x + b.w / 2, y: b.y + b.h / 2 });
                    }}
                  />
                );
              })}
      </div>,
    ),
  ];
  /** What closes an open group: a check closes its copy, a stack or an action closes itself. */
  const closeOf = (f: { id: string }) => (f.id.startsWith('check:') ? toggleCheck : f.id.startsWith('tray:') ? toggleTray : toggleOpen);
  // Open groups: their frames, which a person drags to move the group.
  for (const f of placement.frames) {
    const b = boxOf(f.id) ?? { x: f.x, y: f.y, w: f.w, h: f.h, shape: 'card' as const };
    const id = f.id.slice(f.id.indexOf(':') + 1);
    const isAction = f.id.startsWith('action:') || f.id.startsWith('check:');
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
            onSelect={() => (isAction ? choose(id) : setSelection({ kind: 'node', id }))}
            onClose={() => closeOf(f)(id)}
          />
        ),
      },
    });
  }
  flowNodes.push(layer('layer:top', 4, arcLayer(topLines)));
  for (const n of shown) {
    // Far, a zone is a block with its name, and a place in no zone is its name (above): cards draw from the zones step in.
    if (step === 0) continue;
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
          el: <ActionDot x={DOT_R} y={DOT_R} lit={lit} selected={selected} clock={!!door?.schedule} label={label} onSelect={() => choose(n.id)} onOpen={() => toggleOpen(n.id)} />,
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
            // A state with no screenshot shows the screenshot of its screen.
            picture={cardPicture(face?.picture ?? n.picture)}
            x={0}
            y={0}
            width={CARD_W}
            lit={lit}
            selected={selected}
            door={door ? { locked: door.lock.length > 0, main: door.main, singleUse: door.singleUse, clock: !!door.schedule } : null}
            stack={n.states.length && !open.has(n.id) ? n.states.length + 1 : undefined}
            label={label}
            data-node={n.id}
            pointer={walkAt === n.id && !travel ? <MapPointer role={view.roles.find((r) => r.id === role)?.title} /> : undefined}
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
            return (
              <FrameClose
                key={`close:${f.id}`}
                x={b.x + b.w - 30}
                y={b.y - 11}
                label={`${f.id.startsWith('check:') ? 'Close the check of' : f.id.startsWith('tray:') ? 'Close the tray of' : 'Close'} ${byId.get(id)?.title ?? id}`}
                onClose={() => closeOf(f)(id)}
              />
            );
          })}
          {copies.map((c) => {
            const n = byId.get(c.id)!;
            return (
              <AppMapNode
                key={`copy:${c.id}`}
                kind={n.kind === 'action' ? 'screen' : n.kind}
                title={n.title}
                wireframe={n.wireframe}
                picture={cardPicture(n.picture)}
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
          {closedChecks.map((c) => (
            <ActionDot
              key={`check:${c.id}`}
              x={c.at.x}
              y={c.at.y}
              lit={c.lit}
              label={`Check ${nodeTitle(c.act)}, for ${nodeTitle(c.id)}: double-click to open`}
              onSelect={() => choose(c.id)}
              onOpen={() => toggleCheck(c.id)}
            />
          ))}
          {menuLinks.map((m) => (
            <span key={m.id} data-menu-link={m.ends.join(' ')} data-locked={m.shut || undefined} role="img" aria-label={`Menu: ${m.names.join(', ')}${m.shut ? ', locked' : ''}`} title={`Menu\n${m.names.join('\n')}`} {...stylex.props(s.at(m.at.x, m.at.y), s.menuIcon)}>
              ≡
            </span>
          ))}
          {travel &&
            (() => {
              // The arcs of the step, as drawn; a gap has none, so the pointer goes straight.
              const drawnLines = travel.arcs.map((id) => lines.find((l) => l.id === id)).filter((l): l is MapArc => !!l);
              const [p, q] = [boxOf(travel.from), boxOf(travel.to)];
              const paths = drawnLines.length ? drawnLines : p && q ? [{ points: arcPoints(p, q) }] : [];
              if (!paths.length) return null;
              return <Traveller key={`${travel.from}>${travel.to}:${walk?.length}`} paths={paths} onDone={() => setTravel(null)} />;
            })()}
          {walkAt &&
            !travel &&
            (() => {
              const b = boxOf(walkAt);
              if (!b) return null;
              const at = b.shape === 'dot' ? { x: b.x - CARD_W / 2, y: b.y + 40 } : { x: b.x, y: b.y + b.h + LABEL_H + 8 };
              const title = nodeTitle(walkAt);
              return (
                <>
                  {/* A card draws the pointer under its name; a dot has none, so it stands under the dot. */}
                  {b.shape === 'dot' && (
                    <span {...stylex.props(s.at(b.x - 6, b.y + 14))}>
                      <MapPointer role={view.roles.find((r) => r.id === role)?.title} />
                    </span>
                  )}
                  <div
                    key={`${walkAt}:${walk?.length}`}
                    role="group"
                    aria-label={`Ways out of ${title}`}
                    data-fork={walkAt}
                    {...stylex.props(s.at(at.x, at.y), s.fork(Math.max(1, 1 / t.scale)), s.forkIn)}
                  >
                    <Text variant="label" as="span">
                      {walkDoor
                        ? `Opening ${title}: what does ${nodeTitle(walkDoor)} decide?`
                        : ways.length > 1
                          ? `What happens at ${title}?`
                          : flow && walkStep === flow.steps.length - 1
                          ? `The flow ends here${ways.length ? '. Then:' : ''}`
                          : ways.length
                            ? 'Next'
                            : 'No way on from here in the map'}
                    </Text>
                    {ways.map((w, i) => (
                      <button
                        key={`${w.to}:${w.arcs.join(',')}`}
                        type="button"
                        disabled={w.locked}
                        onClick={(e) => {
                          e.stopPropagation();
                          walkTo(w);
                        }}
                        {...stylex.props(s.forkWay, shared.focusRing, w.flow && s.forkWayFlow, w.error && s.forkWayError, w.locked && s.forkWayLocked)}
                      >
                        <span>
                          {ways.length > 1 && <span {...stylex.props(s.forkKey)}>{i + 1}</span>}
                          {w.name === nodeTitle(w.to) || w.gap ? '' : `${w.name} → `}
                          {nodeTitle(w.to)}
                        </span>
                        <span {...stylex.props(s.forkTag)}>
                          {w.locked
                            ? 'locked'
                            : w.gap
                              ? 'the flow · no arc'
                              : w.flow
                                ? 'the flow'
                                : stepOfWay(w) !== undefined
                                  ? `${walkStep < 0 ? 'rejoins at' : stepOfWay(w)! > walkStep ? 'skips to' : 'back to'} step ${stepOfWay(w)! + 1}`
                                  : w.error
                                    ? 'error'
                                    : 'off the flow'}
                        </span>
                      </button>
                    ))}
                    {!ways.length && (
                      <Button size="sm" variant="ghost" onClick={walkStart}>
                        Walk again
                      </Button>
                    )}
                  </div>
                </>
              );
            })()}
          {hiddenStubs.map((h) => (
            <Text key={`hidden:${h.id}`} variant="small" tone="faint" as="span" title={`${h.count} arcs hidden by the view or the layers`} xstyle={[s.at(h.at.x, h.at.y - 9), s.stubCount]}>
              +{h.count}
            </Text>
          ))}
          {step >= 2 &&
            shown.map((n) => {
              const rows = trayRows.get(n.id);
              const b = boxOf(n.id);
              if (!rows || !b || b.shape !== 'card' || trays.has(n.id)) return null;
              const names = rows.map((r) => nodeTitle(r.action));
              return (
                <button
                  key={`chip:${n.id}`}
                  type="button"
                  data-tray-chip={n.id}
                  aria-label={`${rows.length} actions keep you on ${n.title}: ${names.join(', ')}. Open them`}
                  title={`Stays on this screen\n${names.join('\n')}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTray(n.id);
                  }}
                  {...stylex.props(s.at(b.x + b.w, b.y + b.h - 12), s.chip, light && !light.nodes.has(n.id) && s.chipDark, shared.focusRing)}
                >
                  ↻ {rows.length}
                </button>
              );
            })}
          {[...trays].map(([id, tr]) => {
            const tb = boxOf(`tray:${id}`);
            if (!tb) return null;
            const lit = !light || light.nodes.has(id);
            return tr.rows.map((r) => {
              const inputs = Math.max(0, ...r.arcs.map((a) => a.inputs.length));
              return (
                <div key={`tray:${id}:${r.action}`} data-tray-row={r.action} {...stylex.props(s.at(tb.x + 16, tb.y + r.y), s.trayRow(tr.w - 32))}>
                  <div {...stylex.props(s.trayLine)}>
                    {r.arcs.map((arc) => (
                      <ArcLabel
                        key={arc.id}
                        name={arc.name ?? nodeTitle(r.action)}
                        control={arc.control}
                        x={0}
                        y={0}
                        locked={locked(arc)}
                        lit={lit}
                        selected={selection.kind === 'arc' && selection.id === arc.id}
                        label={`${arc.name}: on ${nodeTitle(id)}, runs ${nodeTitle(r.action)}, and the person stays${locked(arc) ? ', locked' : ''}`}
                        onSelect={() => setSelection({ kind: 'arc', id: arc.id })}
                        onOpen={() => setDetails({ kind: 'arc', id: arc.id })}
                        onDetails={() => setDetails({ kind: 'arc', id: arc.id })}
                        xstyle={s.inFlow}
                      />
                    ))}
                    <Text variant="small" tone="muted" as="span" xstyle={[s.trayNote, !lit && s.chipDark]}>
                      {nodeTitle(r.action)}
                      {inputs > 0 && !r.needs ? ` · needs ${inputs}` : ''}
                    </Text>
                  </div>
                  {r.needs && (
                    <Text variant="small" as="span" xstyle={s.trayNeeds}>
                      {r.needs}
                    </Text>
                  )}
                </div>
              );
            });
          })}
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

  /** The places of a walk or of the trail, each a button that goes back to it. The last one is where you are. */
  const crumbs = (ids: string[], go: (i: number) => void) =>
    ids.map((id, i) => (
      <span key={`${id}-${i}`} {...stylex.props(s.crumb)}>
        {i > 0 && (
          <Text variant="small" tone="faint" as="span">
            ›
          </Text>
        )}
        <Button size="sm" variant={i === ids.length - 1 ? 'secondary' : 'ghost'} onClick={() => go(i)}>
          {nodeTitle(id)}
        </Button>
      </span>
    ));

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
              { id: 'menu', label: 'Menu lines', on: layers.menu, sample: <Sample look="thin" /> },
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
          className="appmap-flow"
          // How the map moves (appMap.css): with the hand at once, with the pointer of a walk slowly, else with a short ease.
          data-motion={moving || draggingNode ? 'moving' : walk && follow ? 'walking' : undefined}
          nodes={flowNodes}
          nodeTypes={NODE_TYPES}
          viewport={{ x: t.x, y: t.y, zoom: t.scale }}
          onViewportChange={(v) => setT({ x: v.x, y: v.y, scale: v.zoom })}
          onMoveStart={(e) => {
            // A move of the map by the code comes with a stand-in event ({ sync: true }), not a DOM event.
            if (!(e instanceof Event)) return;
            setMoving(true);
            // The person moves the map: the camera of a walk stops following, until Follow.
            if (walk) setFollow(false);
          }}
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

      {flow && (
        <nav aria-label="Walk" {...stylex.props(s.trail, s.noSelect)}>
          {!walk ? (
            <Button size="sm" variant="secondary" onClick={walkStart}>
              ▶ Walk this flow
            </Button>
          ) : (
            <>
              <Text variant="label" as="span">
                Walk
              </Text>
              {crumbs(walk.map((w) => w.id), walkBack)}
              <Button size="sm" variant="ghost" disabled={walk.length < 2} onClick={() => walkBack(walk.length - 2)}>
                Back
              </Button>
              <Button size="sm" variant="ghost" onClick={stopWalk}>
                Stop
              </Button>
              {!follow && (
                <Button size="sm" variant="secondary" onClick={() => setFollow(true)}>
                  Follow
                </Button>
              )}
              <span {...stylex.props(s.walkHint)}>→ the flow · 1–9 a way · ← back</span>
            </>
          )}
        </nav>
      )}
      {trail.length > 1 && !line && (
        <nav aria-label="Trail" {...stylex.props(s.trail, s.noSelect)}>
          <Text variant="label" as="span">
            Trail
          </Text>
          {crumbs(trail, (i) => {
            setTrail(trail.slice(0, i + 1));
            setSelection({ kind: 'node', id: trail[i] });
          })}
        </nav>
      )}

      <p aria-live="polite" {...stylex.props(shared.visuallyHidden)}>
        {light ? `${light.nodes.size} places lit.` : mode === 'whole' ? 'The whole map is lit.' : `Flow ${flowId}.`}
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
      if (a.menu) items.push({ term: 'Menu', value: 'Yes: drawn as a faint menu line' });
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
