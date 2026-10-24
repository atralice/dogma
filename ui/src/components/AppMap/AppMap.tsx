import * as stylex from '@stylexjs/stylex';
import { Background, BackgroundVariant, ReactFlow, type Node as FlowNode, type NodeProps, type ReactFlowInstance } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import './appMap.css';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { Button } from '../Button/Button.js';
import { colors, fonts, shadows } from '../../tokens/tokens.stylex.js';
import { CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandPalette, matches } from '../CommandPalette/CommandPalette.js';
import { KeyValue, type KeyValueItem } from '../KeyValue/KeyValue.js';
import { BareModal, Modal, ModalBody, ModalDescription, ModalHeader, ModalTitle } from '../Modal/Modal.js';
import { InlineCode } from '../CodeBlock/CodeBlock.js';
import { Text, TextLink } from '../Text/Text.js';
import { AppMapNode, PlacePicture } from './AppMapNode.js';
import { arcPoints, asVertical, crossings, isVertical, overCards, type Box } from './geometry.js';
import type { Point } from '../Map/Map.js';
import { ArcLabel, MapArcs, arcPath, arcWidth, pointAlong, type MapArc } from './MapArcs.js';
import { LayersControl, MapButton, MapControlBar, MapMenu, RoleSwitch, ViewSelector, ZoomSteps } from './MapControls.js';
import { ActionDot, FrameClose, MapFrame, MapPointer } from './MapPieces.js';
import { MapTry } from './MapTry.js';
import { MapPlacePanel } from './MapPlacePanel.js';
import { useTween } from './useTween.js';
import {
  CARD_W,
  COPY_W,
  DEFAULT_MAP_LAYERS,
  LABEL_H,
  nameWidth,
  arcLanes,
  drawnArcs,
  controlName,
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

/** Nothing lit: no lines draw. */
const NO_LIGHT = { nodes: new Set<string>(), arcs: new Set<string>() };
const KIND_WORD = { screen: 'Screen', state: 'State', message: 'Message', 'third-party': 'Third-party page', cli: 'CLI', action: 'Action' } as const;
/** Far out is the farthest the map zooms: past it, the grid of the surfaces does not change (Antonio, 2026-10-24). */
const MIN_SCALE = 0.2;
/** Zoom shows what a thing is made of, in four steps (brief, Navigation). The scale picks the step. */
const STEPS = ['Surfaces', 'Zones', 'Screens', 'Inside a screen'];
const STEP_SCALE = [0.2, 0.45, 0.9, 1.25];
const stepOf = (scale: number) => (scale < 0.3 ? 0 : scale < 0.62 ? 1 : scale < 1.15 ? 2 : 3);
/** The smallest scale of each step: below it, `stepOf` reads the step before. */
const STEP_FLOOR = [MIN_SCALE, 0.3, 0.62, 1.15];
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
function alongLines(paths: ReadonlyArray<{ points: readonly Point[]; vertical?: boolean; square?: boolean }>, k: number): Point {
  if (typeof document !== 'undefined' && !probe) probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const measured = paths.map((p) => {
    if (!probe?.getTotalLength) return { p, len: Math.hypot(p.points[p.points.length - 1].x - p.points[0].x, p.points[p.points.length - 1].y - p.points[0].y), d: '' };
    const d = arcPath(p.points, p.vertical, p.square).d;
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
/** Where the names of a hub's ways may sit: past the middle first. */
const HUB_SPOTS = [0.65, 0.7, 0.6, 0.75, 0.55, 0.8, 0.5, 0.85, 0.45, 0.4, 0.35];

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
    const weight = lit ? 10 : 1;
    // A dot is small and a person clicks it: a name never covers one, lit or dark.
    if (b.shape === 'dot') return [{ r: { x0: b.x - 10, y0: b.y - 10, x1: b.x + 10, y1: b.y + 10 }, weight: 10 }];
    // The name under a card is as wide as a wide card, also under a tall phone card or a small copy.
    return [
      { r: { x0: b.x - 6, y0: b.y - 14, x1: b.x + b.w + 14, y1: b.y + b.h + 4 }, weight },
      { r: { x0: b.x - 6, y0: b.y + b.h, x1: b.x + Math.max(b.w, CARD_W) + 14, y1: b.y + b.h + LABEL_H + 16 }, weight },
    ];
  });
  const placed: Rect[] = [];
  // A place with many named ways (an admin home): their names sit further along, toward where each goes, so they do
  // not pile up in one column next to it.
  const out = new Map<string, number>();
  for (const n of named) out.set(n.arc.from ?? '', (out.get(n.arc.from ?? '') ?? 0) + 1);
  return named.map((n) => {
    const half = nameWidth(n.arc) / 2;
    const hub = (out.get(n.arc.from ?? '') ?? 0) > 6;
    const spots = hub ? HUB_SPOTS.map((k) => pointAlong(n.points, k)) : [n.at, ...SPOTS.map((k) => pointAlong(n.points, k))];
    let best = { at: n.at, cost: Infinity, r: { x0: 0, y0: 0, x1: 0, y1: 0 } };
    // Only what is in reach of the spots can be covered: the rest of the map is not counted for each spot.
    const reach = { x0: Math.min(...spots.map((p) => p.x)) - half - 80, y0: Math.min(...spots.map((p) => p.y)) - 80, x1: Math.max(...spots.map((p) => p.x)) + half + 120, y1: Math.max(...spots.map((p) => p.y)) + 80 };
    const near = obstacles.filter((o) => overlap(reach, o.r) > 0);
    const nearNames = placed.filter((q) => overlap(reach, q) > 0);
    // On the line first; then just over or under it; then beside it, where a line bows close past the cards.
    for (const [dx, dy] of [0, 40, 80, -40, 120, -80].flatMap((dx) => [0, -14, 14, -NAME_H, NAME_H, -36, 36, -56, 56].map((dy) => [dx, dy]))) {
      for (const p of spots) {
        const at = { x: p.x + dx, y: p.y + dy };
        // A screenshot of the control is a little taller than a pill (D-61).
        const h = n.arc.picture ? 34 : NAME_H;
        const r = { x0: at.x - half, y0: at.y - h / 2, x1: at.x + half, y1: at.y + h / 2 };
        const cost = near.reduce((c, o) => c + overlap(r, o.r) * o.weight, 0) + nearNames.reduce((c, q) => c + overlap(r, q) * 10, 0);
        if (cost < best.cost) best = { at, cost, r };
        if (cost === 0) break;
      }
      if (best.cost === 0) break;
    }
    placed.push(best.r);
    return { ...n, at: best.at };
  });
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
  farList: (size: number) => ({ fontSize: size, lineHeight: 1.45, color: colors.inkMuted, fontFamily: fonts.sans, whiteSpace: 'nowrap', pointerEvents: 'none' }),
  // On the canvas ground, so a line that passes behind does not cross the letters.
  farItem: { padding: 0, paddingInline: 2, borderWidth: 0, backgroundColor: colors.canvas, color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer', pointerEvents: 'auto', textDecorationLine: { default: 'none', ':hover': 'underline' } },
  farHome: { color: colors.ink, fontWeight: 600 },
  farMore: { color: colors.inkFaint },
  farDim: { opacity: 0.45 },
  farHandle: (width: number, height: number) => ({ width, height, cursor: { default: 'grab', ':active': 'grabbing' }, pointerEvents: 'auto', touchAction: 'none' }),
  zoneTitle: { paddingInline: 6, borderRadius: 4, backgroundColor: colors.raised, color: colors.inkMuted, whiteSpace: 'nowrap', pointerEvents: 'none' },
  zoneTitleDim: { opacity: 0.35 },
  // At the zones, the name of a place at a size to read, as wide as the room to the next place.
  zoneName: (size: number, maxWidth: number) => ({ fontSize: size, lineHeight: 1.3, maxWidth, fontFamily: fonts.sans, fontWeight: 500, color: colors.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', pointerEvents: 'none' }),
  dotName: { transform: 'translateX(-50%)', paddingInline: 4, borderRadius: 4, backgroundColor: colors.canvas, color: colors.inkMuted, fontSize: 11, lineHeight: '14px', whiteSpace: 'nowrap', pointerEvents: 'none' },
  stubCount: { fontSize: 10, lineHeight: '18px', pointerEvents: 'auto', cursor: 'help' },
  // The name of a far line: what goes from one surface to the other, at a size to read far out.
  farName: (size: number) => ({
    transform: 'translate(-50%, -50%)',
    width: 'max-content',
    maxWidth: size * 21,
    paddingInline: size * 0.5,
    borderRadius: size * 0.4,
    backgroundColor: colors.canvas,
    color: colors.inkMuted,
    fontSize: size,
    lineHeight: 1.3,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    pointerEvents: 'auto',
    cursor: 'help',
  }),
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
  // A phone and a desktop picture side by side: the phone one narrow and tall, the desktop one wide.
  pictures: { display: 'flex', gap: 16, alignItems: 'flex-start' },
  phoneShot: { flex: '0 0 28%', minWidth: 0 },
  desktopShot: { flex: '1 1 0', minWidth: 0 },
  pictureFit: { objectFit: 'contain', marginBottom: 0 },
  height: (h: number | string) => ({ height: h }),
  // The bar itself takes clicks; the fade around it lets them through to the map.
  controlsOn: { pointerEvents: 'auto', width: 'fit-content', maxWidth: '100%' },
  // The controls float over the map; a fade under them keeps the places behind from showing through as text.
  controls: { position: 'absolute', left: 0, top: 0, right: 0, zIndex: 5, paddingTop: 12, paddingInline: 16, paddingBottom: 18, backgroundImage: `linear-gradient(${colors.canvas} 55%, transparent)`, pointerEvents: 'none' },
  // The map fills its box; React Flow draws the dot grid, moves the map and drags its places.
  viewport: { position: 'absolute', inset: 0, overflow: 'clip', backgroundColor: colors.canvas },
  at: (left: number, top: number) => ({ position: 'absolute', left, top }),
  // A control over the map: its own ground, so a card under it does not read as part of it.
  trail: { position: 'absolute', left: 16, bottom: 16, zIndex: 5, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', maxWidth: 'calc(100% - 32px)', paddingBlock: 4, paddingInline: 8, borderRadius: 8, backgroundColor: colors.panel, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line, boxShadow: shadows.overlay },
  crumb: { display: 'inline-flex', gap: 6, alignItems: 'center' },
  sample: { display: 'block', width: 40, height: 0, borderTopWidth: 2, borderTopStyle: 'solid', borderTopColor: 'currentColor' },
  dashed: { borderTopStyle: 'dashed' },
  dotted: { borderTopStyle: 'dotted' },
  thin: { borderTopWidth: 1, opacity: 0.6 },
  locked: { borderTopStyle: 'dashed', opacity: 0.45 },
  sampleDot: { display: 'block', width: 12, height: 12, marginInline: 14, borderRadius: '50%', borderWidth: 2, borderStyle: 'solid', borderColor: 'currentColor' },
  sampleCopy: { display: 'block', width: 40, textAlign: 'center', lineHeight: 1 },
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
const Sample = ({ look }: { look: 'solid' | 'dashed' | 'dotted' | 'thin' | 'locked' | 'dot' | 'copy' | 'try' }) =>
  look === 'try' ? (
    <span {...stylex.props(s.sampleCopy)}>▶</span>
  ) : look === 'dot' ? (
    <span {...stylex.props(s.sampleDot)} />
  ) : look === 'copy' ? (
    <span {...stylex.props(s.sampleCopy)}>⧉</span>
  ) : (
    <span {...stylex.props(s.sample, look !== 'solid' && s[look])} />
  );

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
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  // A state is a place of its own: a link to one selects it, and the panel says what it does.
  const [selection, setSelection] = useState<MapSelection>({ kind: 'node', id: ['state', 'action'].includes(byId.get(first)?.kind ?? '') ? first : drawnWith(view, new Set(), first) });
  /** The selection the map opened with: until the person picks a place, the zones light every place. */
  const firstSelection = useRef(selection);
  // The person picked a place, or the address named one: only then does the panel of a place open.
  const picked = selection !== firstSelection.current || !!(initialSelected && byId.has(initialSelected));
  const [layers, setLayers] = useState<MapLayers>(DEFAULT_MAP_LAYERS);
  // No role at first: the map shows the whole app. A role is a choice in Layers; then what it cannot open is dark.
  const [role, setRole] = useState('');
  // The trail holds places, never an action: opened at an action, it starts at the start of the map.
  const [trail, setTrail] = useState<string[]>(() => [drawnWith(view, new Set(), byId.get(first)?.kind === 'action' ? start : first)]);
  const [details, setDetails] = useState<MapSelection | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  /** Try the app: the place it starts at, while it is open. */
  const [tryAt, setTryAt] = useState<string | null>(null);
  /** The panel of the selected place: open unless the person hid it. The ways that a row of it lights. */
  const [panelOpen, setPanelOpen] = useState(true);
  const [hoverArcs, setHoverArcs] = useState<string[] | null>(null);
  const lastPanel = useRef<string | null>(null);
  const panelW = useRef(0);
  /** The scale when the person started to move the map: a zoom far out goes on to the next step. */
  const moveFrom = useRef<number | null>(null);
  /** Far out, the surface under the pointer when a zoom started: a zoom in goes to it. */
  const moveOver = useRef<{ x: number; y: number } | null>(null);
  const farPx = useRef<{ x0: number; y0: number; w: number; h: number; k: number } | null>(null);
  // The camera. React Flow moves the map itself, so a pan or a zoom does not draw the map again: the map draws again
  // only for a new zoom step, or, far out, for names that grow or shrink with the scale. `t` is what the map was drawn
  // for; `cam` is where the camera is now.
  // With no place to open at, the map opens far out, on the apps and their screens: what the app is, before where a
  // line goes. A link to a place opens at the screens.
  const [t, setDrawnAt] = useState({ x: 0, y: 0, scale: STEP_SCALE[initialSelected && byId.has(initialSelected) ? 2 : 0] });
  const cam = useRef(t);
  const flowApi = useRef<ReactFlowInstance | null>(null);
  const drawAgain = (a: number, b: number) => stepOf(a) !== stepOf(b) || (stepOf(b) <= 1 && Math.abs(a - b) / a > 0.03);
  const seen = useCallback((v: { x: number; y: number; scale: number }) => {
    cam.current = v;
    setDrawnAt((old) => (drawAgain(old.scale, v.scale) ? v : old));
  }, []);
  /** Move the camera from code: the map moves, and draws again only when it must. */
  const setT = useCallback(
    (next: { x: number; y: number; scale: number } | ((old: { x: number; y: number; scale: number }) => { x: number; y: number; scale: number })) => {
      const v = typeof next === 'function' ? next(cam.current) : next;
      if (v === cam.current) return;
      flowApi.current?.setViewport({ x: v.x, y: v.y, zoom: v.scale });
      seen(v);
    },
    [seen],
  );
  // top: the height of the controls over the map; they take two rows in a narrow window.
  const [size, setSize] = useState({ w: 1200, h: 720, top: CONTROLS_H });
  const bar = useRef<HTMLDivElement>(null);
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
  const step = flowId ? 2 : stepOf(t.scale);
  // A card shows its screenshot from the Screens step in: further out it is too small to read, and many cards would load.
  const cardPicture = (path?: string) => (step >= 2 && path && hrefs?.picture ? hrefs.picture(path) : undefined);
  // The state selected in a stack when it closes is the face of its card: closed, the card shows that state and its arcs.
  // The check of a door: the action it names runs before the place opens. Each door draws its own copy, closed as a dot
  // on the door; open, in the place of the card, with its outcomes.
  const checks = useMemo(() => doorChecks(view), [view]);
  const [checksOpen, setChecksOpen] = useState<Set<string>>(() => new Set());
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
  /** The errors an action in a tray can end on, by name: the row says them, as the action has no dot to fork at (D-67). */
  const failsOf = (action: string) => [
    ...new Set(view.arcs.filter((a) => a.from === action && a.error && !hidden.has(a.to)).map((a) => byId.get(d(a.to))?.title ?? a.to)),
  ];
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
        const note = `${byId.get(r.action)?.title ?? ''}${inputs ? ` · needs ${inputs}` : ''}${failsOf(r.action).length ? ` · can fail: ${failsOf(r.action).join(', ')}` : ''}`;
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
  /** Far out, where the person dragged each surface from its place in the grid, in px on the screen. */
  const [farMoved, setFarMoved] = useState<Record<string, Point>>({});
  const [movedBy, setMovedBy] = useState<Record<string, Record<string, { dx: number; dy: number }>>>({});
  const shape = flowId ? `flow:${flowId}` : 'map';
  const moved = useMemo(() => movedBy[shape] ?? {}, [movedBy, shape]);
  const setMoved = (f: (m: Record<string, { dx: number; dy: number }>) => Record<string, { dx: number; dy: number }>) =>
    setMovedBy((all) => ({ ...all, [shape]: f(all[shape] ?? {}) }));
  // Placement, by rules that every change goes through:
  // 1. a column whose places a layer hides gives its room back: the columns after it move left;
  // 2. an open group (a stack of states, an action, a tray, a check) opens where it is, and what it would cover moves
  //    down out of its way: the group and the camera stay, so you still see what you opened;
  // 3. a place a person dragged keeps its move, with all that it holds.
  const placement = useMemo(() => {
    const boxes = new Map<string, Box>();
    for (const n of view.nodes) {
      const b = base(n.id);
      if (b) boxes.set(n.id, b);
    }
    // The copies of the map are places too: they make room and move with the rest. A flow line has none.
    if (!line) for (const c of view.copies) if (!hidden.has(c.id)) boxes.set(c.key, c.box);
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
    /** An open action or check: its box and its frame, over the map. */
    const placeGroup = (key: string, g: ReturnType<typeof openAction>, frame: GroupFrame) => {
      boxes.set(key, g.box);
      frames.push(frame);
    };
    // Stacks first, so an action inside a stack opens there; then left to right.
    const stackFirst = (id: string) => (byId.get(id)?.states.length ? 0 : 1);
    for (const id of [...open].sort((p, q) => stackFirst(p) - stackFirst(q) || (boxes.get(p)?.x ?? 0) - (boxes.get(q)?.x ?? 0))) {
      // A copy of an action opens where the copy is, the place you double-clicked, not at the action far away.
      const copyOfAct = id.startsWith('copy:') ? view.copies.find((c) => c.key === id && c.box.shape === 'dot') : undefined;
      if (copyOfAct) {
        const at = boxes.get(id);
        if (at && !hidden.has(copyOfAct.id)) {
          const g = openAction(view, copyOfAct.id, at);
          placeGroup(id, g, { ...g.frame, id: `action:${id}` });
        }
        continue;
      }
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
    // Rule 2: what an open group would cover in its surface moves down, with all under it in those columns; the
    // surfaces under that one move down as much as it grows. The group and all left, right and over it stay.
    if (!line) {
      const inBand = (x: Box, b: (typeof view.bands)[number]) => x.x >= b.x - 1 && x.x <= b.x + b.width + 1 && x.y >= b.y - 1 && x.y <= b.y + b.height + 1;
      const bandOf = new Map<string, number>();
      for (const [k, b] of boxes) {
        const i = view.bands.findIndex((x) => inBand(b, x));
        if (i >= 0) bandOf.set(k, i);
      }
      const bottom = view.bands.map((b) => b.y + b.height);
      const landed = new Set(Object.values(view.copyOf));
      const extent = (b: Box) => (b.shape === 'dot' ? { x0: b.x - 10, x1: b.x + 10, y0: b.y - 10, y1: b.y + 10 } : { x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h + LABEL_H });
      /** Move places down, with the open groups that they hold. */
      const down = (keys: string[], dy: number) => {
        const all = new Set(keys);
        for (const k of boxes.keys()) if (keys.some((g) => holds(g, k))) all.add(k);
        for (const k of all) boxes.set(k, { ...boxes.get(k)!, y: boxes.get(k)!.y + dy });
        for (const f of frames) if (all.has(owner.get(f.id) ?? '')) f.y += dy;
      };
      for (const f of frames) {
        const g = owner.get(f.id)!;
        const band = bandOf.get(g);
        // A group inside an open stack makes its room in the stack.
        if (owner.has(g) || band === undefined) continue;
        const r = { x0: f.x, x1: f.x + f.w, y0: f.y, y1: f.y + f.h };
        const ofGroup = (k: string) => k === g || owner.get(k) === g;
        // An action between the screen and its states is part of the open stack: it stays in it.
        const between = (k: string) =>
          byId.get(k)?.kind === 'action' && view.arcs.some((a) => a.to === k && !!a.from && ofGroup(a.from)) && view.arcs.some((a) => a.from === k && ofGroup(a.to));
        const zone = [...boxes].filter(([k, b]) => {
          if (k === g || owner.has(k) || bandOf.get(k) !== band) return false;
          const e = extent(b);
          return e.x1 > r.x0 && e.x0 < r.x1 && e.y1 > r.y0 && !between(k);
        });
        // A copy that no arc lands on does not show: it makes no room, but it moves with its column.
        const hit = zone.filter(([k, b]) => (!k.startsWith('copy:') || landed.has(k)) && extent(b).y0 < r.y1);
        if (!hit.length) continue;
        const dy = r.y1 + 40 - Math.min(...hit.map(([, b]) => extent(b).y0));
        down(zone.map(([k]) => k), dy);
        const grow = Math.max(...zone.map(([k]) => extent(boxes.get(k)!).y1)) + 40 - bottom[band];
        if (grow <= 0) continue;
        const own = view.bands[band];
        const under = view.bands.map((_, i) => i).filter((i) => i !== band && view.bands[i].y >= bottom[band] - 1 && view.bands[i].x < own.x + own.width && view.bands[i].x + view.bands[i].width > own.x);
        down([...boxes.keys()].filter((k) => under.includes(bandOf.get(k) ?? -1) && !owner.has(k)), grow);
        bottom[band] += grow;
        for (const i of under) bottom[i] += grow;
      }
    }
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
  // Before the person picks a place (or the address names one), every place is lit and no place's lines draw: the
  // map shows what the app holds, not the ways of the place it opened at (review, 2026-10-24).
  const allLit = !picked && !flowId && mode === 'lantern' && !zoneFocus;
  const light = mode === 'lantern' ? (allLit ? NO_LIGHT : (zoneLight ?? hop)) : null;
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
    // Room over the places for the name: large at the zones step.
    const top = step === 1 ? Math.max(42, (FAR_LABEL / t.scale) * 2.1 + 10) : 42;
    return r ? { ...z, x: r.x0 - 20, y: r.y0 - top, w: r.x1 - r.x0 + 40, h: r.y1 - r.y0 + top + 12 } : z;
  };
  // A surface holds the places in its band.
  const surfaceRect = (b: (typeof view.bands)[number]) => {
    // Surfaces sit side by side: a place is in the band whose box holds it, the copies too.
    const inBand = (x: Box) => x.y >= b.y - 1 && x.y <= b.y + b.height + 1 && x.x >= b.x - 1 && x.x <= b.x + b.width + 1;
    const ids = [
      ...view.nodes.filter((n) => n.box && inBand(n.box) && !hidden.has(n.id)).map((n) => n.id),
      ...view.copies.filter((c) => copiesUsed.has(c.key) && inBand(c.box)).map((c) => c.key),
    ];
    const r = around(ids);
    return r
      ? { x: r.x0 - 40, y: r.y0 - 56, width: r.x1 - r.x0 + 80, height: r.y1 - r.y0 + 80 }
      : { x: b.x - 40, y: b.y - 56, width: b.width + 80, height: b.height + 80 };
  };
  // The zones step shows the zones of a surface by their names, large. Their places stay: a place that you can see at a
  // zoom does not go away at it.
  const shown = useMemo(
    () => view.nodes.filter((n) => (line ? n.id in line.boxes : placement.boxes.has(n.id) && (n.box || placement.owner.has(n.id)) && !hidden.has(n.id))),
    [view, line, hidden, placement],
  );
  const lanes = useMemo(() => arcLanes(view, arcs, open), [view, arcs, open]);
  /** The actions whose ways out go to places of different roles: their ways out are named by role. */
  const roleFork = useMemo(() => {
    const m = new Map<string, true>();
    for (const n of view.nodes.filter((x) => x.kind === 'action')) {
      const sets = new Set(view.arcs.filter((a) => a.from === n.id && !a.error && a.kind === 'move').map((a) => (byId.get(a.to)?.roles ?? []).join(',')));
      if (sets.size > 1) m.set(n.id, true);
    }
    return m;
  }, [view, byId]);
  /** The actions between two places of an open stack: they are in the group too. */
  const groupActs = useMemo(() => {
    const inStack = (id: string) => placement.owner.has(id) || (open.has(id) && !!byId.get(id)?.states.length);
    const into = new Set(view.arcs.filter((a) => inStack(a.to)).map((a) => a.from));
    return new Set(view.arcs.filter((a) => a.from && inStack(d(a.from)) && into.has(a.to) && byId.get(a.to)?.kind === 'action').map((a) => a.to));
  }, [view, open, placement, byId, d]);
  const routes = useRef({ key: '', got: new Map<string, Point[]>() });
  const landed = useMemo(() => new Set(Object.values(view.copyOf)), [view]);
  const arcById = useMemo(() => new Map(view.arcs.map((a) => [a.id, a])), [view]);
  const doors = useMemo(() => new Map(view.arcs.filter((a) => a.kind === 'door').map((a) => [a.to, a] as const).reverse()), [view]);
  const width = line ? line.width : view.width;
  const height = line ? line.height : view.height;

  // The canvas: a viewport that moves over the map.
  const viewport = useRef<HTMLDivElement>(null);
  /** The wheel moves the map: no transition, so the zoom follows the wheel. */
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight, top: Math.max(CONTROLS_H, (bar.current?.offsetHeight ?? 0) - 18) }));
    ro.observe(el);
    if (bar.current) ro.observe(bar.current);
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
  /** The next selection comes from search, the trail or a door: the map brings it on the screen. */
  const goTo = useRef(false);
  /** The person has selected something since the map opened: the map now follows the selection. */
  const followed = useRef(false);
  // A click selects. The map moves only to bring a selection that is off the screen on it (search, the trail, a link):
  // a click on a place that you can see moves nothing. A flow fits the width of the screen.
  useEffect(() => {
    // A walk has its own camera.
    if (walk) return;
    if (line) {
      // A flow opens at a size to read, from its first step: a long flow scrolls to the right.
      // The whole flow fits the window when it can be read there (down to half size); a longer one scrolls.
      const scale = Math.min(1.2, Math.max(0.5, (size.w - 64) / width));
      const fits = width * scale <= size.w - 64;
      setT({ scale, x: fits ? (size.w - width * scale) / 2 : 24, y: size.top + (size.h - size.top) / 2 - (height / 2) * scale });
      return;
    }
    const c = centreOf(selection);
    if (!c) return;
    const sel = selection.kind === 'node' ? target.get(d(selection.id)) : undefined;
    // The place that the map opens at is in the middle of the screen; later, a selection is moved as little as it takes.
    const centre = (middle = false) =>
      setT((old) => {
        // The panel of the selected place covers the right side: the middle is the middle of what is left.
        const w = size.w - panelW.current;
        if (middle) return { ...old, x: w / 2 - c.x * old.scale, y: size.top + (size.h - size.top) / 2 - c.y * old.scale };
        const b = sel ?? { x: c.x, y: c.y, w: 0, h: 0 };
        const [x0, y0] = [old.x + b.x * old.scale, old.y + b.y * old.scale];
        // The card of the ways under the pointer is part of what must show.
        const fork = selection.kind === 'node' && selection.id === walkAt ? 60 + 40 * Math.max(1, ways.length) : 0;
        const [x1, y1] = [old.x + (b.x + b.w) * old.scale, old.y + (b.y + b.h + (sel ? LABEL_H : 0)) * old.scale + fork];
        // Clear of the controls on top and of the trail or the walk at the bottom.
        const [left, top, right, bottom] = [24, size.top + 24, w - 24, size.h - 64];
        if (x0 >= left && x1 <= right && y0 >= top && y1 <= bottom) return old;
        // Partly on the screen: moved as little as it takes. Off the screen: centred.
        if (x1 < 0 || x0 > w || y1 < size.top || y0 > size.h) return { ...old, x: w / 2 - c.x * old.scale, y: size.h / 2 - c.y * old.scale };
        const dx = x0 < left ? left - x0 : x1 > right ? Math.max(right - x1, left - x0) : 0;
        const dy = y0 < top ? top - y0 : y1 > bottom ? Math.max(bottom - y1, top - y0) : 0;
        return { ...old, x: old.x + dx, y: old.y + dy };
      });
    // The whole map fits on the screen when it can at the zoom step it is at, so every place shows.
    const fitWhole = () => {
      const n = stepOf(cam.current.scale);
      // Far out, the map is the grid of the surfaces: centred in the window, at the scale it is at.
      const g = farPx.current;
      if (n === 0 && g && !line) {
        const sc = cam.current.scale;
        const top = size.top + FAR_LABEL * 2.5 * g.k;
        setT({ scale: sc, x: (size.w - g.w) / 2 - g.x0 * sc, y: top + Math.max(16, (size.h - top - g.h) / 2) - g.y0 * sc });
        return true;
      }
      // Far out, the names of the surfaces stand over them, large: room for them under the controls.
      const names = n <= 1 ? FAR_LABEL * 2.5 : 0;
      const scale = Math.min(STEP_SCALE[n], (size.w - 64) / width, (size.h - size.top - 40 - names) / height);
      if (scale < STEP_FLOOR[n]) return false;
      setT({ scale, x: (size.w - width * scale) / 2, y: size.top + names + (size.h - size.top - names - height * scale) / 2 });
      return true;
    };
    // After a new selection, wait out a double-click: if the map moved at once, the second click would miss the place.
    // A new size or view centres at once.
    // A map that fits on the screen opens whole, so every place shows; then it follows the selection.
    if (shownSelection.current === selection) {
      if (!((mode === 'whole' || !followed.current) && fitWhole())) centre(!followed.current);
      return;
    }
    shownSelection.current = selection;
    followed.current = true;
    // A click selects what you can see: the map does not move. Only a way to a place you may not see (search, the
    // trail, a door, a link) brings it on the screen.
    if (!goTo.current) return;
    goTo.current = false;
    const timer = setTimeout(() => centre(), DOUBLE_CLICK_MS);
    return () => clearTimeout(timer);
    // Centre on a new selection only: opening a group does not move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, line, mode, size.w, size.h, size.top, width, height]);
  // The address keeps the place and the view, so a link opens the same map.
  useEffect(() => {
    // The address keeps what the person chose: a map opened far out keeps a clean address until then.
    if (!syncUrl || (!followed.current && !initialSelected)) return;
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

  /** The roles of a place: those of its screen, for a state. */
  const placeRoles = (id: string) => (byId.get(byId.get(id)?.screen ?? id) ?? byId.get(id))?.roles ?? [];
  /** The surface a place is in, by name. */
  const surfaceTitle = (id: string) => {
    const n = byId.get(byId.get(id)?.screen ?? id) ?? byId.get(id);
    return view.bands.find((b) => b.surface === n?.surface)?.title;
  };
  /** Where trying the app starts: the selected place, or the screen that starts a selected action or arc. */
  // The panel shows the selected place or action at the screens zoom, in the lantern; not over Try it or a flow. It
  // floats over the map, so it never moves the map.
  const panelId = selection.kind === 'node' && byId.get(selection.id) ? selection.id : lastPanel.current;
  lastPanel.current = panelId;
  const showPanel = panelOpen && picked && !tryAt && !line && mode === 'lantern' && step >= 2 && !!panelId;
  panelW.current = showPanel ? 340 : 0; // PANEL_W of MapPlacePanel
  const tryStart = () => {
    const id = selection.kind === 'node' ? selection.id : (view.arcs.find((a) => a.id === selection.id)?.from ?? start);
    if (byId.get(id)?.kind !== 'action') return id;
    return view.arcs.find((a) => a.to === id && a.from && byId.get(a.from)?.kind !== 'action')?.from ?? start;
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
      return { scale, x: size.w * 0.38 - (b.x + b.w / 2) * scale, y: size.top + (size.h - size.top) * 0.32 - (b.y + b.h / 2) * scale };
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
    goTo.current = true;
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
  // A double-click opens: an action or a stack in place; another place in Try it, as a person uses it.
  const openNode = (n: PlacedNode) => (n.kind === 'action' || n.states.length ? toggleOpen(n.id) : setTryAt(n.id));
  /** Pick a state of a stack: its card shows it, with its arcs, and it is selected. */
  const pickFace = (screen: string, state: string) => {
    setFaces((f) => ({ ...f, [screen]: state }));
    choose(screen);
  };
  const locked = (a: AppMapGraphArc) => !!role && a.lock.length > 0 && !a.lock.includes(role);
  /** The map shows one role at a time (brief): a place that the role does not have is dark, unless it is selected. */
  const roleHas = (id: string) => {
    const roles = byId.get(id)?.roles ?? [];
    return !role || roles.length === 0 || roles.includes(role);
  };
  /**
   * A surface belongs to the chosen role when its home does: a page in it that has no role (an error page) does not
   * light the rest. The far view and the zones say the same (review, 2026-10-24).
   */
  const surfaceLit = (b: { surface: string }) => {
    const home = view.surfaceDoors[b.surface];
    return !home || roleHas(home);
  };
  const selectedNode = selection.kind === 'node' ? d(selection.id) : null;
  const nodeTitle = (id: string) => byId.get(id)?.title ?? id;

  // Lines and their names.
  const lines: MapArc[] = [];
  const named: Array<{ arc: AppMapGraphArc; at: { x: number; y: number }; lit: boolean; text: string; points: Array<{ x: number; y: number }> }> = [];
  // An open group covers what is under it: its frame, its lines and its places draw above the rest of the map. An
  // action that leads from an open stack into it draws there too, so its dot shows inside the frame.
  const inStack = (id: string) => placement.owner.has(id) || (open.has(id) && !!byId.get(id)?.states.length);
  const openAct = (id: string) =>
    open.has(id) && (byId.get(id)?.kind === 'action' || id.startsWith('copy:')) && placement.boxes.get(id)?.shape === 'card';
  const inGroup = (id: string) => inStack(id) || openAct(id) || groupActs.has(id);
  // The copies that arcs land on are cards too: a line goes around them.
  const cardBoxes = [
    ...shown.filter((n) => n.kind !== 'action').map((n) => ({ id: n.id, b: boxOf(n.id)! })),
    ...(step > 0 && !line ? view.copies.filter((c) => landed.has(c.key) && !open.has(c.key) && !hidden.has(c.id)).map((c) => ({ id: c.key, b: boxOf(c.key)! })) : []),
  ].filter((c) => !!c.b && c.b.shape === 'card');
  // Routing a line around the cards is the slow part of a redraw. The same ends past the same cards take the same
  // route, so a click, which changes only what is lit, routes nothing again.
  const cardsKey = cardBoxes.map((c) => `${c.id}:${Math.round(c.b.x)},${Math.round(c.b.y)},${Math.round(c.b.w)},${Math.round(c.b.h)}`).join(';');
  if (routes.current.key !== cardsKey) routes.current = { key: cardsKey, got: new Map() };
  // The name under a narrow phone card is wider than the card: a line keeps clear of it too.
  const obstacles = (ends: string[]) => cardBoxes.filter((c) => !ends.includes(c.id)).map((c) => ({ ...c.b, w: Math.max(c.b.w + 12, 120) }));
  const route = (points: Point[], ends: string[]) => {
    // While a place is dragged, its lines go straight: routing every line around every card at each move is slow.
    // They go around the cards again when it is dropped.
    if (draggingNode) return points;
    const k = `${ends.join('|')} ${points.map((p) => `${p.x},${p.y}`).join(' ')}`;
    let r = routes.current.got.get(k);
    if (!r) routes.current.got.set(k, (r = overCards(points, obstacles(ends))));
    return r;
  };
  const copyById = new Map(view.copies.map((c) => [c.key, c.id]));
  /** The copies that an arc on the map lands on: a copy with no arc to it does not show. */
  const copiesUsed = new Set<string>();
  /** The copies that a lit line lands on. A copy stands for one way in: with no lit line to it, it is dark, as the copies of the same place elsewhere. */
  const litCopies = new Set<string>();
  /** The places and dots that a lit line leads into. */
  const litInto = new Set<string>();
  /** The actions that the selected place starts: their ways on are the selection's own ways too. */
  const fromSelected = new Set(selectedNode ? view.arcs.filter((a) => a.from && d(a.from) === selectedNode && byId.get(a.to)?.kind === 'action').map((a) => a.to) : []);
  const busy = showPanel && !!selectedNode && arcs.filter((a) => a.name && a.from && d(a.from) === selectedNode).length > 6;
  const ends: Array<{ a: AppMapGraphArc; copy?: string; from: Box; to: Box; raw: Point[]; pair: string }> = [];
  for (const a of arcs) {
    // A link in a message goes in through the check of the door (brief, rule 8): to its dot, or to its open box.
    // An arc to a place in another surface, or to a shared error page, lands on the copy near where it starts.
    const copy = !line && placement.boxes.has(view.copyOf[a.id]) && copyById.get(view.copyOf[a.id]) === d(a.to) ? view.copyOf[a.id] : undefined;
    const through = !copy && !line && step >= 2 && a.via && checks.get(d(a.to)) === a.via ? d(a.to) : undefined;
    const card = boxOf(copy ?? d(a.to));
    const checkAt: Box | undefined =
      through && card ? (checksOpen.has(through) ? boxOf(`check:${through}`) : checkDotAt(card)) : undefined;
    const [from, to] = [boxOf(d(a.from!)), checkAt ?? card];
    if (!from || !to) continue;
    ends.push({ a, copy, from, to, raw: arcPoints(from, to, lanes.get(a.id) ?? 0), pair: `${d(a.from!)}>${copy ?? d(a.to)}:${a.kind}:${a.error}` });
  }
  // Ways from one place to the same place (four controls on Inicio that open Invitaciones) are one line: their names
  // sit along it. Side by side, they read as a tangle.
  const pairs = new Map<string, number>();
  for (const e of ends) pairs.set(e.pair, (pairs.get(e.pair) ?? 0) + 1);
  for (const e of ends) if ((pairs.get(e.pair) ?? 0) > 1) e.raw = arcPoints(e.from, e.to, 0);
  // Many lines from one side of a card (a hub, as an admin home) leave from points along that side, in the order of
  // where they go, so they fan out and their names do not pile up in one place. Many lines into one side, the same.
  const fan = (side: 'out' | 'in') => {
    const groups = new Map<string, typeof ends>();
    for (const e of ends) {
      const [b, p] = side === 'out' ? [e.from, e.raw[0]] : [e.to, e.raw[e.raw.length - 1]];
      // Straight lines and lines with a bend alike: each leaves the side at its own point.
      if (b.shape !== 'card' || e.raw.length > 3 || isVertical(e.raw) || p.x !== (side === 'out' ? b.x + b.w : b.x)) continue;
      const k = `${b.x},${b.y}`;
      groups.set(k, [...(groups.get(k) ?? []), e]);
    }
    for (const g of groups.values()) {
      // One port for each line: ways merged into one line share it.
      const ports = [...new Set(g.map((e) => e.pair))];
      if (ports.length < 3) continue;
      const other = (e: (typeof g)[number]) => (side === 'out' ? e.raw[1].y : e.raw[e.raw.length - 2].y);
      const at = new Map(ports.map((p) => [p, other(g.find((e) => e.pair === p)!)]));
      ports.sort((p, q) => at.get(p)! - at.get(q)!);
      for (const e of g) {
        const k = ports.indexOf(e.pair);
        const b = side === 'out' ? e.from : e.to;
        const y = b.y + (b.h * (k + 1)) / (ports.length + 1);
        const last = e.raw.length - 1;
        e.raw = e.raw.map((pt, j) => ((side === 'out' ? j === 0 : j === last) ? { ...pt, y } : pt));
      }
    }
  };
  fan('out');
  fan('in');
  // Lines that leave a card from its bottom (to a card under it) spread along the right of the bottom edge: the
  // name and the address are under its left.
  const downs = new Map<string, typeof ends>();
  for (const e of ends) if (isVertical(e.raw) && e.from.shape === 'card' && e.raw[0].y === e.from.y + e.from.h) downs.set(`${e.from.x},${e.from.y}`, [...(downs.get(`${e.from.x},${e.from.y}`) ?? []), e]);
  for (const g of downs.values()) {
    const ports = [...new Set(g.map((e) => e.pair))];
    if (ports.length < 2) continue;
    for (const e of g) {
      const k = ports.indexOf(e.pair);
      const x = e.from.x + e.from.w * 0.45 + ((e.from.w * 0.5) * (k + 0.5)) / ports.length;
      e.raw = asVertical([{ ...e.raw[0], x }, ...e.raw.slice(1)]);
    }
  }
  for (const { a, copy, from, to, raw } of ends) {
    if (copy) copiesUsed.add(copy);
    const points = route(raw, [d(a.from!), d(a.to), copy ?? '']);
    // The lantern keeps every arc in its place, dark, as it keeps the places: a click changes only what is lit. Inside
    // an open stack too: a big stack with all its ways lit is a knot, so a click on a state lights its ways.
    const lit = (!light || light.arcs.has(a.id)) && roleHas(d(a.from!));
    if (copy && lit) litCopies.add(copy);
    if (lit) litInto.add(d(a.to));
    // The selection's own ways: from it, and on from the actions it starts.
    const own =
      (selectedNode !== null && (d(a.from!) === selectedNode || (byId.get(a.from!)?.kind === 'action' && fromSelected.has(a.from!)))) || (selection.kind === 'arc' && selection.id === a.id);
    // Other lit ways (into the selection, or near it) show a step back: the selection's own ways lead.
    const hovered = !!hoverArcs?.includes(a.id);
    // While a row of the panel is pointed at, the selection's other ways step back too: only that way leads.
    const near = ((!own && lit && !!light) || (own && !!hoverArcs)) && !hovered && mode === 'lantern' && !walked.has(a.id);
    const target = byId.get(d(a.to));
    lines.push({
      id: a.id,
      points,
      vertical: isVertical(points),
      // The selection's own ways are lit by colour, not by weight: thin lines keep the map calm.
      width: hovered ? 3.5 : a.menu ? 1.2 : near ? Math.min(1.5, arcWidth(a.weight)) : own && mode === 'lantern' ? Math.min(2.2, arcWidth(a.weight)) : arcWidth(a.weight),
      tone: hovered ? 'accent' : locked(a) || a.menu ? 'faint' : a.error ? 'crit' : near ? 'muted' : (own && mode === 'lantern') || walked.has(a.id) ? 'accent' : 'ink',
      dash: locked(a) || a.error ? 'dashed' : a.kind === 'side-effect' ? 'dotted' : 'solid',
      lit: lit || hovered,
      arrow: target?.kind !== 'action' || openAct(target.id),
      label: a.name ? `${a.name}: to ${target?.title ?? a.to}` : `to ${target?.title ?? a.to}`,
    });
    // A selected place names its own ways out; the ways into it stay lit lines, as their names belong to other places.
    // A busy place (more than 6 named ways) with its panel open: the panel names its ways, so the map draws the lines
    // and names only the way that a row points at. Names on a busy place pile up.
    const quiet = busy && d(a.from!) === selectedNode && !hovered;
    const showName = a.name && !quiet && (flowId || (mode === 'lantern' && lit && (selectedNode === null || d(a.from!) === selectedNode || inGroup(d(a.from!)))) || (selection.kind === 'arc' && selection.id === a.id) || hovered);
    if (showName) named.push({ arc: a, at: nameAt(a, points, from, to), lit, text: a.name!, points });
    // An action that sends each role to its own place (log in: athletes to Hoy, trainers to Atletas): each way out
    // says which role takes it, so the fork reads without the role switch.
    const forRole = !a.name && byId.get(d(a.from!))?.kind === 'action' && target?.roles.length ? roleFork.get(d(a.from!)) : undefined;
    if (forRole && lit && (step >= 2 || flowId)) {
      const text = target!.roles.map((r) => view.roles.find((x) => x.id === r)?.title ?? r).join(' · ');
      named.push({ arc: { ...a, name: text }, at: nameAt({ ...a, name: text }, points, from, to), lit, text, points });
    }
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
        const points = route(arcPoints(cb, tb, lane), [to, n.id]);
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
  if (!line && step >= 2 && layers.menu) {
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
      const points = route(arcPoints(from, to), [p, q]);
      // A menu line that cannot go around the cards is not drawn: a menu is on most screens, and its long lines across
      // the map would hide the arcs. The details of the place list where its menu goes.
      // Tested with a margin: a menu line is optional, so it keeps well clear of cards and their names.
      if (crossings(points, obstacles([p, q]).map((b) => ({ ...b, x: b.x - 10, y: b.y - 6, w: b.w + 20, h: b.h + 12 }))) > 0) continue;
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
    const drawnIds = new Set(lines.map((l) => l.id));
    // A menu arc that a menu line tells is not hidden.
    // An arc into a tray is not hidden: the chip or the tray tells it.
    const byEnd = new Map<string, AppMapGraphArc[]>();
    for (const a of view.arcs) {
      if (!a.from || a.kind === 'door' || linked.has(a.id) || stays.has(a.to)) continue;
      const [p, q] = [d(a.from), d(a.to)];
      if (p === q) continue;
      for (const e of [p, q]) byEnd.set(e, [...(byEnd.get(e) ?? []), a]);
    }
    for (const n of shown) {
      if (n.kind === 'action') continue;
      const mine = byEnd.get(n.id) ?? [];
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
  // The actions that the selected place starts say what they are, small, under their dot: a line does not end at a
  // circle with no name.
  const zoneTitles = step >= 2 ? view.zones.map(zoneRect).map((z) => ({ x0: z.x, x1: z.x + Math.min(z.w, 240), y0: z.y, y1: z.y + 30 })) : [];
  const dotNames =
    step >= 2 && mode === 'lantern' && !line
      ? [...fromSelected]
          .filter((id) => !openAct(id) && boxOf(d(id))?.shape === 'dot' && d(id) === id)
          .map((id) => {
            const b = boxOf(id)!;
            const t = nodeTitle(id);
            const text = t.length > 26 ? `${t.slice(0, 25).replace(/\s+\S*$/, '')}…` : t;
            return { id, x: b.x, y: b.y + 11, text, w: text.length * 5.6 + 10 };
          })
          // A name that would sit on the title of a zone or on a card stays on hover only; a dot that no lit line
          // reaches has no name, as no line shows where it is from.
          .filter((n) => litInto.has(n.id))
          .filter((n) => !zoneTitles.some((z) => n.x + n.w / 2 > z.x0 && n.x - n.w / 2 < z.x1 && n.y + 14 > z.y0 && n.y < z.y1))
          .filter((n) => !cardBoxes.some(({ b }) => n.x + n.w / 2 > b.x - 30 && n.x - n.w / 2 < b.x + b.w + 6 && n.y + 14 > b.y - 12 && n.y < b.y + b.h + LABEL_H))
      : [];
  const labels =
    step >= 2
      ? placeNames(named, [
          ...dotNames.flatMap((n) => Array.from({ length: Math.ceil(n.w / 16) + 1 }, (_, k) => ({ box: { x: n.x - n.w / 2 + k * 16, y: n.y + 7, w: 0, h: 0, shape: 'dot' as const }, lit: true }))),
          ...shown.map((n) => ({ box: boxOf(n.id), lit: !light || light.nodes.has(n.id) })),
          ...[...trays.keys()].map((id) => ({ box: boxOf(`tray:${id}`), lit: true })),
          ...view.copies.filter((c) => copiesUsed.has(c.key)).map((c) => ({ box: boxOf(c.key), lit: !light || litCopies.has(c.key) })),
          // The dot of a door's check, left of its card.
          ...closedChecks.map((c) => ({ box: { x: c.at.x, y: c.at.y, w: 0, h: 0, shape: 'dot' as const }, lit: c.lit })),
          // The title of each zone, over its top edge: a name does not run into it.
          ...view.zones.map(zoneRect).flatMap((z) => Array.from({ length: Math.ceil(Math.min(z.w, 220) / 16) }, (_, k) => ({ box: { x: z.x + 8 + k * 16, y: z.y + 16, w: 0, h: 0, shape: 'dot' as const }, lit: true }))),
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
    const names = n <= 1 ? FAR_LABEL * 2.5 : 0;
    const top = size.top + names;
    const scale = STEP_SCALE[n];
    // Far out, the grid of the surfaces is centred in the window: it has its own size on the screen.
    const g = farPx.current;
    if (n === 0 && g && !line) {
      setT({ scale, x: (size.w - g.w) / 2 - g.x0 * scale, y: size.top + FAR_LABEL * 2.5 * g.k + Math.max(16, (size.h - size.top - FAR_LABEL * 2.5 * g.k - g.h) / 2) - g.y0 * scale });
      return;
    }
    const c = at ?? (n === 0 ? { x: width / 2, y: height / 2 } : (centreOf(selection) ?? { x: width / 2, y: height / 2 }));
    // Centred on the point, but a map larger than the screen does not leave an empty side: its edge stops at the edge.
    const clamp = (v: number, room: number, len: number, from: number) => (len <= room ? from + (room - len) / 2 : Math.min(from + 24, Math.max(from + room - len - 24, v)));
    // At the screens, the panel of the selection floats over the right of the map: centre in the room left of it.
    const room = size.w - (n >= 2 && panelOpen && picked && !tryAt && !line && mode === 'lantern' ? 340 : 0);
    setT({
      scale,
      x: clamp(room / 2 - c.x * scale, room, width * scale, 0),
      y: clamp(top + (size.h - top) / 2 - c.y * scale, size.h - top, height * scale, top),
    });
  };
  const groupLine = (l: MapArc) => {
    const a = arcById.get(l.id);
    return l.id.startsWith('open:') || l.id.startsWith('check:') || (!!a && (inGroup(a.to) || inGroup(a.from ?? '')));
  };
  const topLines = lines.filter(groupLine);
  const baseLines = lines.filter((l) => !groupLine(l));
  // Far out, the map draws each place one time (brief, Surfaces and zones): a surface that leads to another shows one
  // arc from its main door to the place it leads to when that is a main door, else to the main door of that surface.
  const farLines: MapArc[] = [];
  const farNames: Array<{ id: string; at: Point; box: Rect; text: string; all: string[] }> = [];
  /** Far out, the screens of a surface by name, its home first; a name that two screens share once, with how many. */
  /**
   * Far out, each surface is the list of its screens by name, its home first, a name that two screens share once with
   * how many. The surfaces sit in a tidy grid there, titles on one line: where the places sit closer in does not matter.
   */
  type FarSurface = { list: Array<{ id: string; title: string; home: boolean; n: number }>; more: number; size: number; at: Point; box: Rect; frame: { x: number; y: number; width: number; height: number }; r: number; c: number };
  const winW = size.w;
  // A big window shows the far grid larger, up to half again: the names stay easy to read and the grid fills it.
  let farK = 1;
  const farGrid = (() => {
    if (step !== 0 || line) return new Map<string, FarSurface>();
    // Sizes on the screen first, then in map units at the end.
    const px = FAR_LABEL * 0.85;
    const lists = view.bands.map((b) => {
      const inBand = (x: Box) => x.x >= b.x - 1 && x.x <= b.x + b.width + 1 && x.y >= b.y - 1 && x.y <= b.y + b.height + 1;
      const home = view.surfaceDoors[b.surface];
      const names = new Map<string, { id: string; title: string; home: boolean; n: number }>();
      for (const n of view.nodes
        .filter((x) => x.kind === 'screen' && !x.error && x.box && inBand(x.box))
        .sort((p, q) => Number(q.id === home) - Number(p.id === home) || p.box!.y - q.box!.y || p.box!.x - q.box!.x)) {
        const e = names.get(n.title);
        if (e) e.n++;
        else names.set(n.title, { id: n.id, title: n.title, home: n.id === home, n: 1 });
      }
      const list = [...names.values()];
      const shown = list.slice(0, 14);
      const w = Math.max(b.title.length * 0.9, ...shown.map((e) => e.title.length + 3)) * px * 0.62 + px * 3.2;
      const h = (Math.max(1, shown.length) + 1) * px * 1.45 + px * 1.6;
      return { b, list: shown, more: list.length - shown.length, w, h };
    });
    // Room between the boxes for the lines and their names.
    // Between columns, room for a line's name; between rows, for the lines' tracks.
    const [colGap, rowGap] = [FAR_LABEL * 17, FAR_LABEL * 10];
    // As many columns as the window holds, up to three: a narrow window gets a taller grid, never a cut one.
    const widthsFor = (c: number) => Array.from({ length: c }, (_, k) => Math.max(...lists.filter((_, i) => i % c === k).map((l) => l.w)));
    const sum = (v: number[], gap = colGap) => v.reduce((a, x) => a + x, 0) + gap * (v.length - 1);
    let cols = Math.min(3, lists.length);
    while (cols > 1 && sum(widthsFor(cols)) > winW - 64) cols--;
    const rowH = Array.from({ length: Math.ceil(lists.length / cols) }, (_, r) => Math.max(...lists.slice(r * cols, r * cols + cols).map((l) => l.h)));
    farK = Math.max(1, Math.min(1.5, (winW - 96) / sum(widthsFor(cols)), (size.h - size.top - 64) / (sum(rowH, rowGap) + FAR_LABEL * 2.5)));
    const m = farK / t.scale;
    const colW = widthsFor(cols).map((v) => v * m);
    const [sz, g, gr] = [px * m, colGap * m, rowGap * m];
    const [x0, y0] = [Math.min(...view.bands.map((b) => b.x)), Math.min(...view.bands.map((b) => b.y))];
    // The size of the grid on the screen, for the camera to centre it.
    farPx.current = { x0, y0, w: sum(widthsFor(cols)) * farK, h: sum(rowH, rowGap) * farK, k: farK };
    const out = new Map<string, FarSurface>();
    lists.forEach((l, i) => {
      const [c, r] = [i % cols, Math.floor(i / cols)];
      const mv = farMoved[l.b.surface] ?? { x: 0, y: 0 };
      const x = x0 + colW.slice(0, c).reduce((a, v) => a + v + g, 0) + mv.x / t.scale;
      const y = y0 + rowH.slice(0, r).reduce((a, v) => a + v * m + gr, 0) + mv.y / t.scale;
      const at = { x: x + sz * 1.6, y: y + sz * 1.4 };
      const box: Rect = { x0: at.x, y0: at.y, x1: at.x + Math.max(...l.list.map((e) => e.title.length + 3), 4) * sz * 0.6, y1: at.y + (l.list.length + 1) * sz * 1.45 };
      out.set(l.b.surface, { list: l.list, more: l.more, size: sz, at, box, frame: { x, y, width: l.w * m, height: l.h * m }, r, c });
    });
    return out;
  })();
  const FAR = FAR_LABEL * farK;
  const farList = (b: (typeof view.bands)[number]): FarSurface => farGrid.get(b.surface) ?? { list: [], more: 0, size: 0, at: { x: 0, y: 0 }, box: { x0: 0, y0: 0, x1: 0, y1: 0 }, frame: { x: 0, y: 0, width: 0, height: 0 }, r: 0, c: 0 };
  if (!line && step === 0) {
    const bandAt = (x: Box) => view.bands.find((b) => x.x >= b.x - 1 && x.x <= b.x + b.width + 1 && x.y >= b.y - 1 && x.y <= b.y + b.height + 1);
    const ways = new Map<string, number>();
    /** What the ways between two surfaces are: the names of their arcs, or where they lead. */
    const what = new Map<string, Set<string>>();
    // The title of each surface, over its top left corner, large at this zoom.
    const titles = view.bands.map((b) => {
      const r = farList(b).frame;
      return { x0: r.x, y0: r.y - (FAR * 2.4) / t.scale, x1: r.x + (b.title.length * FAR * 0.8) / t.scale, y1: r.y + 4 / t.scale };
    });
    // The lists of screens are in the way too: a line's name does not cover them.
    titles.push(...view.bands.map((b) => farList(b).box));
    for (const c of view.copies) {
      const real = byId.get(c.id)?.box;
      // A copy of an action is where a surface starts it: its arcs stay in that surface, so no one goes far.
      if (c.box.shape === 'dot') continue;
      const [from, to] = [bandAt(c.box), real && bandAt(real)];
      if (!from || !to || from === to) continue;
      const src = view.surfaceDoors[from.surface];
      const dst = view.mainDoors.includes(c.id) ? c.id : view.surfaceDoors[to.surface];
      if (!src || !dst || src === dst) continue;
      const key = `${src}>${dst}`;
      const through = view.arcs.filter((a) => view.copyOf[a.id] === c.key);
      ways.set(key, (ways.get(key) ?? 0) + through.length);
      const names = what.get(key) ?? new Set<string>();
      const by = (a: AppMapGraphArc) => nodeTitle(copyById.get(a.from!) ?? drawnWith(view, new Set(), a.from!));
      // A way to go is named by its control; a side effect, by the action that changes the far place.
      for (const a of through) names.add(a.kind === 'side-effect' ? `~${by(a)}` : a.name ?? by(a));
      what.set(key, names);
    }
    // One line for each two surfaces that lead to each other, with an arrow at each end that a way goes to: two lines
    // side by side, one each way, read as one and their names mix (review, 2026-10-24).
    const pairs = new Map<string, { a: string; b: string; n: number }>();
    for (const [key, n] of ways) {
      const [src, dst] = key.split('>');
      const id = src < dst ? `${src}|${dst}` : `${dst}|${src}`;
      const p = pairs.get(id) ?? { a: src, b: dst, n: 0 };
      p.n += n;
      pairs.set(id, p);
    }
    // The lines go through the gaps of the grid, so none crosses a box: side to side between two boxes next to each
    // other in a row, else through the gap between the rows (or under the row), out of the bottom or the top of a box.
    // Each line has its own place on the edge of a box and its own track in a gap, so no two lines draw as one.
    const routes = new Map<string, Point[]>();
    {
      const u = farK / t.scale;
      const cells = [...farGrid.values()];
      const cellOf = (id: string) => {
        const b0 = byId.get(id)?.box;
        const band = b0 && bandAt(b0);
        return band && farList(band);
      };
      const bottomOf = (r: number) => Math.max(...cells.filter((f) => f.r === r).map((f) => f.frame.y + f.frame.height));
      const topOf = (r: number) => Math.min(...cells.filter((f) => f.r === r).map((f) => f.frame.y)) - (FAR * 2.4) / t.scale;
      type Side = 'top' | 'bottom' | 'left' | 'right';
      type Spec = { key: string; P: FarSurface; Q: FarSurface; sp: Side; sq: Side; gap?: string; g?: number; room?: number };
      const specs: Spec[] = [];
      for (const [key, { a: src, b: dst }] of pairs) {
        const [P, Q] = [cellOf(src), cellOf(dst)];
        if (!P || !Q || P === Q) continue;
        if (P.r === Q.r && Math.abs(P.c - Q.c) === 1) specs.push({ key, P, Q, sp: Q.c > P.c ? 'right' : 'left', sq: Q.c > P.c ? 'left' : 'right' });
        // In one row with a box between: under the row, in the gap to the next row when there is one, with its lines.
        else if (P.r === Q.r) {
          const below = cells.some((f) => f.r === P.r + 1);
          specs.push({ key, P, Q, sp: 'bottom', sq: 'bottom', gap: `gap:${P.r}`, g: below ? (bottomOf(P.r) + topOf(P.r + 1)) / 2 : bottomOf(P.r) + 30 * u, room: below ? topOf(P.r + 1) - bottomOf(P.r) : 60 * u });
        }
        else {
          const [hi, lo] = P.r < Q.r ? [P.r, Q.r] : [Q.r, P.r];
          specs.push({ key, P, Q, sp: P.r < Q.r ? 'bottom' : 'top', sq: P.r < Q.r ? 'top' : 'bottom', gap: `gap:${hi}`, g: (bottomOf(hi) + topOf(lo)) / 2, room: topOf(lo) - bottomOf(hi) });
        }
      }
      // The places on each edge, in the order of where the lines go, so they do not cross at the box.
      const ports = new Map<string, Array<{ key: string; toward: number }>>();
      const port = (f: FarSurface, side: Side, key: string, other: FarSurface) => {
        const id = `${f.r}:${f.c}:${side}`;
        const toward = side === 'left' || side === 'right' ? other.frame.y : other.frame.x + (other.c > f.c ? 1 : 0);
        ports.set(id, [...(ports.get(id) ?? []), { key, toward }]);
      };
      for (const sp of specs) {
        port(sp.P, sp.sp, sp.key, sp.Q);
        port(sp.Q, sp.sq, sp.key, sp.P);
      }
      const at = (f: FarSurface, side: Side, key: string): Point => {
        const list = [...(ports.get(`${f.r}:${f.c}:${side}`) ?? [])].sort((p, q) => p.toward - q.toward || (p.key < q.key ? -1 : 1));
        const i = list.findIndex((x) => x.key === key);
        const k = (i + 1) / (list.length + 1);
        const fr = f.frame;
        // Top and bottom: right of the title, which is over the left of a box.
        if (side === 'top') return { x: fr.x + fr.width * (0.45 + 0.5 * k), y: fr.y - 6 * u };
        if (side === 'bottom') return { x: fr.x + fr.width * (0.45 + 0.5 * k), y: fr.y + fr.height + 6 * u };
        return { x: side === 'left' ? fr.x - 6 * u : fr.x + fr.width + 6 * u, y: fr.y + Math.min(fr.height, 120 * u) * k };
      };
      // The tracks in each gap, as far apart as a name is high, so each name sits on its own track.
      const tracks = new Map<string, Spec[]>();
      for (const sp of specs) if (sp.gap) tracks.set(sp.gap, [...(tracks.get(sp.gap) ?? []), sp]);
      for (const sp of specs) {
        const [e0, e1] = [at(sp.P, sp.sp, sp.key), at(sp.Q, sp.sq, sp.key)];
        if (!sp.gap) {
          // Side to side: straight, at the height of its places.
          const y = (e0.y + e1.y) / 2;
          routes.set(sp.key, [{ ...e0, y }, { x: (e0.x + e1.x) / 2, y }, { ...e1, y }]);
          continue;
        }
        const list = tracks.get(sp.gap)!;
        const i = list.indexOf(sp);
        // Clear of the boxes over and under the gap.
        const step = Math.min(26 * u, Math.max(0, Math.min(...list.map((x) => x.room ?? 0)) - 32 * u) / Math.max(1, list.length - 1));
        const g = sp.g! + (i - (list.length - 1) / 2) * step;
        // Square corners, a little round (the line is `square`).
        routes.set(sp.key, Math.abs(e1.x - e0.x) < 1 ? [e0, e1] : [e0, { x: e0.x, y: g }, { x: e1.x, y: g }, e1]);
      }
    }
    /** The ways from one surface to the other: the names of its controls first, then what it changes there. */
    const waysOf = (src: string, dst: string) => {
      const all = [...(what.get(`${src}>${dst}`) ?? [])];
      return { goes: all.filter((x) => !x.startsWith('~')), changes: all.filter((x) => x.startsWith('~')).map((x) => x.slice(1)) };
    };
    // The lines with the most ways first: they get their names first.
    for (const [key, { a: src, b: dst, n }] of [...pairs].sort((p, q) => q[1].n - p[1].n)) {
      // From the box of one surface to the box of the other: far out, a line says that one app leads to the other, so it
      // starts and ends at the apps, not at a row of their lists (Antonio, 2026-10-24).
      const points = routes.get(key);
      if (!points) continue;
      const [there, back] = [waysOf(src, dst), waysOf(dst, src)];
      const hasThere = ways.has(`${src}>${dst}`);
      const hasBack = ways.has(`${dst}>${src}`);
      const say = (from: string, to: string, w: { goes: string[]; changes: string[] }) =>
        `${nodeTitle(from)} → ${nodeTitle(to)}: ${[...w.goes, ...w.changes.map((x) => `${x} (changes ${nodeTitle(to)})`)].join(', ')}`;
      const all = [...(hasThere ? [say(src, dst, there)] : []), ...(hasBack ? [say(dst, src, back)] : [])];
      farLines.push({ id: `far:${key}`, points, square: true, head: (8 * farK) / t.scale, width: ((1 + Math.min(3, n) * 0.2) * farK) / t.scale, tone: 'ink', arrow: hasThere, arrowStart: hasBack, lit: roleHas(src) && roleHas(dst), label: all.join('\n') });
      // A far line says what goes from one surface to the other, so it is not only a line (Antonio, 2026-10-23).
      // Every line has a short name far out: its first two ways, and how many more; all of them on hover.
      // A name in brackets stands for text the person types (a placeholder): a plain name says more, so it goes first.
      const goes = [...new Set([...there.goes, ...back.goes])].sort((p, q) => Number(p.startsWith('(')) - Number(q.startsWith('(')));
      const name = (k: number) => (goes.length ? `${goes.slice(0, k).join(', ')}${goes.length > k ? ` +${goes.length - k}` : ''}` : 'Shared data');
      // On its own line, at the first spot that no other far name, no surface title and no list covers. A short line
      // that has no room for two names takes one, and how many more.
      const sized = (text: string) => {
        const [w, h] = [Math.min(text.length, 40) * FAR * 0.58 + FAR, FAR * 1.9].map((v) => v / t.scale);
        return { text, w, h, box: (at: Point) => ({ x0: at.x - w / 2, x1: at.x + w / 2, y0: at.y - h / 2, y1: at.y + h / 2 }) };
      };
      // First along its longest straight piece (its track in a gap), then anywhere along it.
      const fr = Array.from({ length: 19 }, (_, i) => 0.5 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.05);
      const longest = points.slice(1).reduce((best, q, i) => (Math.hypot(q.x - points[i].x, q.y - points[i].y) > Math.hypot(best[1].x - best[0].x, best[1].y - best[0].y) ? [points[i], q] : best), [points[0], points[1]] as Point[]);
      const spots = [...fr.map((k) => pointAlong(longest, k)), ...fr.map((k) => pointAlong(points, k))];
      // Not over another line either, so it is clear which line a name is for.
      const others = [...routes].filter(([k]) => k !== key).flatMap(([, pts]) => Array.from({ length: 41 }, (_, i) => pointAlong(pts, i / 40)));
      // The ends of its own line show too, with their arrows.
      const ends = [points[0], points[points.length - 1]];
      const clear = (q: Point, r: Rect, m = 0) => q.x < r.x0 - m || q.x > r.x1 + m || q.y < r.y0 - m || q.y > r.y1 + m;
      const free = (r: Rect): boolean =>
        [...titles, ...farNames.map((f) => f.box)].every((o) => overlap(r, o) === 0) && others.every((q) => clear(q, r)) && ends.every((q) => clear(q, r, (24 * farK) / t.scale));
      // Over the line, beside it, when the line is too short to carry it.
      const lifted = (h: number) => spots.map((a) => ({ x: a.x, y: a.y - h * 0.75 }));
      const fit = [name(2), name(1)].map(sized).flatMap((z) => [...spots, ...lifted(z.h)].map((a) => ({ z, a }))).find(({ z, a }) => free(z.box(a))) ?? { z: sized(name(1)), a: spots[0] };
      const { text, box } = fit.z;
      const at = fit.a;
      // A line that the chosen role hides has no name.
      const shows = !role || (roleHas(src) && roleHas(dst)) || !!layers.others;
      if (shows) farNames.push({ id: key, at, box: box(at), text, all });
    }
  }

  const doorOf = (id: string) => doors.get(id);
  const mainDoorItems = view.mainDoors.map((id) => ({ id, label: byId.get(id)?.title ?? id, meta: byId.get(id)?.address }));

  // The map on React Flow: each place, dot and open group is a node that a person can drag; the areas, the lines and
  // the names are layers, one node each over the whole map, that let the hand through except on their own controls.
  // The lines draw in two layers: under the open groups and over them.
  // In the lantern, a line that the selection does not light is hidden, unless the layer "Lines of other places" is on:
  // dark lines that run off to far places read as noise (Antonio, 2026-10-23).
  const arcLayer = (arcs: MapArc[]) => (
    <MapArcs
      width={width}
      height={height}
      arcs={light && !layers.others ? arcs.filter((l) => l.lit !== false) : arcs}
      onSelect={(id) => view.arcs.some((a) => a.id === id) && setSelection({ kind: 'arc', id })}
      onOpen={(id) => view.arcs.some((a) => a.id === id) && setDetails({ kind: 'arc', id })}
    />
  );
  const zonesAll = allLit;
  // At the zones, a card's own name is too small to read: the names draw at a size to read, over the map (below).
  const zones = step === 1 && !line;
  const zoneNames: Array<{ id: string; x: number; y: number; text: string; lit: boolean }> = [];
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
                labelSize={step <= 1 ? FAR / t.scale : undefined}
                xstyle={step >= 2 && s.surfaceSubtle}
                lit={surfaceLit(b)}
                {...(() => {
                  // Far out, a surface is as big as the list of its screens: one padding all round.
                  const r = surfaceRect(b);
                  return step === 0 && farList(b).list.length ? farList(b).frame : r;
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
                label={z.title}
                labelSize={step === 1 ? FAR_LABEL / t.scale : undefined}
                x={z.x}
                y={z.y}
                width={z.w}
                height={z.h}
                selected={zoneFocus === z.id}
                lit={!light || allLit || zoneFocus === z.id || step < 2 || [...light.nodes].some((id) => byId.get(id)?.zone === z.id)}
                onSelect={() => {
                  setZoneFocus(zoneFocus === z.id ? null : z.id);
                  if (step < 2) zoomTo(2, { x: z.x + z.w / 2, y: z.y + z.h / 2 });
                }}
              />
            ))}
          {/* At the zones, before a place is picked, no lines: the zoom shows what each app holds. */}
          {arcLayer(step === 0 ? farLines : zones && zonesAll ? [] : baseLines)}
      </div>,
    ),
  ];
  /** What closes an open group: a check closes its copy, a stack or an action closes itself. */
  const closeOf = (f: { id: string }) => (f.id.startsWith('check:') ? toggleCheck : f.id.startsWith('tray:') ? toggleTray : toggleOpen);
  // Far out, the map is the grid of the surfaces only: open groups wait, closed in, for the next zoom in.
  const far = step === 0 && !line;
  // Open groups: their frames, which a person drags to move the group.
  for (const f of far ? [] : placement.frames) {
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
            onSelect={() => (isAction ? choose(copyById.get(id) ?? id) : setSelection({ kind: 'node', id }))}
            onClose={() => closeOf(f)(id)}
          />
        ),
      },
    });
  }
  flowNodes.push(layer('layer:top', 4, arcLayer(far || (zones && zonesAll) ? [] : topLines)));
  for (const n of shown) {
    // Far out, the main doors stand out and the other places show faint, so a surface shows what it holds.
    // Far out, a surface lists its screens by name (below): only its main doors are drawn, where the lines between
    // surfaces start and end.
    // Far out, a surface is its box and the list of its screens: no card is drawn.
    if (step === 0) continue;
    const b = boxOf(n.id);
    if (!b) continue;
    const top = inGroup(n.id);
    // At the zones, before the person picks a place, every place of the chosen role is lit: the zoom shows what the app
    // holds, not the ways of the place the map opened at.
    const lit = ((zonesAll || !light || light.nodes.has(n.id)) && roleHas(n.id)) || top || (selection.kind === 'node' && d(selection.id) === n.id);
    const selected = picked && selection.kind === 'node' && d(selection.id) === n.id;
    const label = `${KIND_WORD[n.kind]} ${n.title}${n.error ? ', error' : ''}${n.states.length ? `, ${n.states.length + 1} states` : ''}`;
    const door = doorOf(n.id);
    if (n.kind === 'action') {
      if (openAct(n.id)) continue;
      // An action shows only on a lit line (at the zones) or once a place is picked: alone, a dot says nothing.
      if (zonesAll || (zones && !light?.nodes.has(n.id))) continue;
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
    if (zones) zoneNames.push({ id: n.id, x: b.x, y: b.y + b.h, text: n.title, lit });
    const face = !open.has(n.id) && faces[n.id] && faces[n.id] !== n.id ? byId.get(faces[n.id]) : undefined;
    flowNodes.push({
      id: `place:${n.id}`,
      type: 'el',
      position: { x: b.x, y: b.y },
      width: CARD_W,
      height: b.h + LABEL_H,
      zIndex: top ? 5 : 1,
      data: {
        drag: n.id,
        el: (
          <AppMapNode
            kind={n.kind}
            title={zones ? '' : n.title}
            meta={zones ? undefined : face ? `state · ${face.title}` : metaOf(n)}
            error={face ? face.error : n.error}
            wireframe={n.wireframe}
            // A state with no screenshot shows the screenshot of its screen.
            picture={cardPicture(face?.picture ?? n.picture)}
            x={0}
            y={0}
            width={CARD_W}
            card={b.w !== CARD_W ? { w: b.w, h: b.h } : undefined}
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
  // The copies of far places: places on the map like the rest, under an open group, and a person can drag them.
  for (const c of view.copies) {
    if (!(step > 0 && copiesUsed.has(c.key) && !open.has(c.key))) continue;
    // At the zones, a copy shows only with the lit line that leads to it.
    if ((zones && !litCopies.has(c.key)) || zonesAll) continue;
    const n = byId.get(c.id)!;
    const b = boxOf(c.key)!;
    const lit = (zonesAll || !light || litCopies.has(c.key)) && roleHas(c.id);
    // A copy of an action is its dot, where another surface starts it.
    if (b.shape === 'dot') {
      flowNodes.push({
        id: `place:${c.key}`,
        type: 'el',
        position: { x: b.x - DOT_R, y: b.y - DOT_R },
        width: DOT_R * 2,
        height: DOT_R * 2,
        zIndex: 1,
        data: {
          drag: c.key,
          el: <ActionDot x={DOT_R} y={DOT_R} lit={lit} selected={selection.kind === 'node' && selection.id === c.id} label={`Copy of action ${n.title}`} onSelect={() => choose(c.id)} onOpen={() => toggleOpen(c.key)} />,
        },
      });
      continue;
    }
    const w = Math.max(COPY_W, b.w);
    if (zones) zoneNames.push({ id: c.key, x: b.x, y: b.y + b.h, text: n.title, lit });
    flowNodes.push({
      id: `place:${c.key}`,
      type: 'el',
      position: { x: b.x, y: b.y },
      width: w,
      height: b.h + LABEL_H,
      zIndex: 1,
      data: {
        drag: c.key,
        el: (
          <AppMapNode
            kind={n.kind === 'action' ? 'screen' : n.kind}
            title={zones ? '' : n.title}
            error={n.error}
            wireframe={n.wireframe}
            picture={cardPicture(n.picture)}
            x={0}
            y={0}
            width={w}
            card={b.w < COPY_W ? { w: b.w, h: b.h } : undefined}
            copy
            // A copy says that it is one, and where the place itself is.
            // The ⧉ badge says that it is a copy; under its name, the app the place is in, so a way into another
            // role's app says so.
            meta={view.bands.find((x) => x.surface === n.surface)?.title ?? 'copy'}
            lit={lit}
            selected={selection.kind === 'node' && d(selection.id) === c.id}
            label={`Copy of ${KIND_WORD[n.kind].toLowerCase()} ${n.title}, in ${view.bands.find((x) => x.surface === n.surface)?.title ?? 'another place'}`}
            data-copy-of={c.id}
            data-map-copy
            onSelect={() => choose(c.id)}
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
          {(far ? [] : placement.frames).map((f) => {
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
          {(far ? [] : copies).map((c) => {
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
                label={`Copy of ${KIND_WORD[n.kind].toLowerCase()} ${n.title}`}
                data-copy-of={c.id}
                onSelect={() => choose(c.id)}
              />
            );
          })}
          {zoneNames.map((z) => {
            // As wide as the room to the next name to its right in the same row, and no wider than a short name.
            const next = Math.min(...zoneNames.filter((o) => o !== z && o.x > z.x && Math.abs(o.y - z.y) < 30 / t.scale).map((o) => o.x));
            const maxWidth = Math.min(160 / t.scale, (Number.isFinite(next) ? next - z.x : Infinity) - 8 / t.scale);
            return (
              <span key={`zn:${z.id}`} data-zone-name={z.id} {...stylex.props(s.at(z.x, z.y + 3 / t.scale), s.zoneName(11 / t.scale, Math.max(CARD_W, maxWidth)), !z.lit && s.farDim)}>
                {z.text}
              </span>
            );
          })}
          {(far ? [] : dotNames).map((n) => (
            <span key={`dotname:${n.id}`} data-dot-name={n.id} {...stylex.props(s.at(n.x, n.y), s.dotName)}>
              {n.text}
            </span>
          ))}
          {(far ? [] : closedChecks).map((c) => (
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
          {/* Far out, each surface says what it holds: its screens by name, its home first. */}
          {step === 0 &&
            !line &&
            view.bands.map((b) => {
              const { list, more, size, at, frame } = farList(b);
              if (!list.length) return null;
              return [
                // The box of a surface: a drag moves it, a click zooms in on it.
                <div
                  key={`drag:${b.surface}`}
                  data-surface-drag={b.surface}
                  aria-hidden
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    const start = { x: e.clientX, y: e.clientY };
                    const from = farMoved[b.surface] ?? { x: 0, y: 0 };
                    let moved = false;
                    const move = (ev: PointerEvent) => {
                      const [dx, dy] = [ev.clientX - start.x, ev.clientY - start.y];
                      if (!moved && Math.hypot(dx, dy) < 4) return;
                      moved = true;
                      setFarMoved((o) => ({ ...o, [b.surface]: { x: from.x + dx, y: from.y + dy } }));
                    };
                    const up = () => {
                      window.removeEventListener('pointermove', move);
                      window.removeEventListener('pointerup', up);
                      if (!moved) zoomTo(1, { x: view.width / 2, y: b.y + b.height / 2 });
                    };
                    window.addEventListener('pointermove', move);
                    window.addEventListener('pointerup', up);
                  }}
                  {...stylex.props(s.at(frame.x, frame.y), s.farHandle(frame.width, frame.height))}
                />,
                <div
                  key={`list:${b.surface}`}
                  data-surface-list={b.surface}
                  // The surfaces of other roles dim with their frame.
                  {...stylex.props(s.at(at.x, at.y), s.farList(size), !surfaceLit(b) && s.farDim)}
                >
                  {list.map((e) => (
                    <div key={e.title}>
                      {/* A name goes to its screen, at the zoom of the screens. */}
                      <button
                        type="button"
                        onClick={() => {
                          const box = byId.get(e.id)?.box;
                          goTo.current = true;
                          choose(e.id);
                          if (box) zoomTo(2, { x: box.x + box.w / 2, y: box.y + box.h / 2 });
                        }}
                        {...stylex.props(s.farItem, e.home && s.farHome, shared.focusRing)}
                      >
                        {e.home ? '⌂ ' : ''}
                        {e.title}
                        {e.n > 1 ? ` ×${e.n}` : ''}
                      </button>
                    </div>
                  ))}
                  {more > 0 && <div {...stylex.props(s.farMore)}>+{more} more</div>}
                </div>,
              ];
            })}
          {/* The title of a zone over the lines: a line passing behind it does not strike it through. */}
          {step >= 2 &&
            !line &&
            view.zones.map(zoneRect).map((z) => (
              <span key={`zt:${z.id}`} aria-hidden {...stylex.props(text.label, s.at(z.x + 14, z.y + 10), s.zoneTitle, !(!light || allLit || zoneFocus === z.id || [...light.nodes].some((id) => byId.get(id)?.zone === z.id)) && s.zoneTitleDim)}>
                {z.title}
              </span>
            ))}
          {farNames.map((f) => (
            <span key={`far:${f.id}`} data-far-name={f.id} title={f.all.join('\n')} {...stylex.props(s.at(f.at.x, f.at.y), s.farName(FAR / t.scale))}>
              {f.text}
            </span>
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
                    {failsOf(r.action).length > 0 && (
                      <Text variant="small" tone="crit" as="span" xstyle={[s.trayNote, !lit && s.chipDark]} title="The action can fail: the person sees this error">
                        · can fail: {failsOf(r.action).join(', ')}
                      </Text>
                    )}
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
              // What the screen shows; the note that tells two like controls apart is on hover, with the whole name.
              name={controlName(arc.name!).text}
              control={arc.control}
              x={at.x}
              y={at.y}
              inputs={arc.inputs}
              picture={cardPicture(arc.picture)}
              pictureWidth={nameWidth(arc) - 24}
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
      <div ref={bar} {...stylex.props(s.controls, s.noSelect)}>
        <MapControlBar xstyle={s.controlsOn}>
          {/* With a role chosen, the flows of that role: its jobs, not every flow of the app. */}
          <ViewSelector value={mode} flows={role ? view.flows.filter((f) => `flow:${f.id}` === mode || f.steps.some((x) => placeRoles(x).includes(role))) : view.flows} onChange={setMode} />
          <RoleSwitch roles={view.roles} role={role} onRole={setRole} />
          <MapMenu label="Main doors" trigger="Doors" sections={[{ heading: 'Main doors', items: mainDoorItems }]} onChange={enter} />
          <LayersControl
            layers={[
              { id: 'errors', label: 'Errors', on: layers.errors, sample: <Sample look="dashed" /> },
              { id: 'sideEffects', label: 'Side effects', on: layers.sideEffects, sample: <Sample look="dotted" /> },
              { id: 'menu', label: 'Menu lines', on: layers.menu, sample: <Sample look="thin" /> },
              { id: 'others', label: 'Lines of other places', on: !!layers.others, sample: <Sample look="locked" /> },
            ]}
            onToggle={(id) => setLayers((l) => ({ ...l, [id]: !l[id as keyof typeof l] }))}
            roles={[]}
            legend={[
              { sample: <Sample look="solid" />, label: 'A way: a link or a button takes you there' },
              { sample: <Sample look="dot" />, label: 'An action: the app runs it, then sends you on' },
              { sample: <Sample look="locked" />, label: 'Locked for the role you picked' },
              { sample: <Sample look="copy" />, label: 'A copy of a place shown elsewhere' },
              { sample: <Sample look="try" />, label: 'Double-click a screen, or ▶ Try it: use it as a person would' },
            ]}
          />
          {!line && (
            <ZoomSteps
              step={step}
              steps={STEPS}
              // Closer in, the buttons zoom on the middle of what you see: the map does not jump to the selection.
              onChange={(n) => {
                const c = cam.current;
                const room = size.w - panelW.current;
                zoomTo(n, step >= 1 && n >= 1 ? { x: (room / 2 - c.x) / c.scale, y: (size.top + (size.h - size.top) / 2 - c.y) / c.scale } : undefined);
              }}
            />
          )}
          <MapButton shortcut="/" onClick={() => setSearch('')}>
            Search
          </MapButton>
          <MapButton onClick={() => setTryAt(tryStart())}>▶ Try it</MapButton>
          {!panelOpen && <MapButton onClick={() => setPanelOpen(true)}>☰ What you can do</MapButton>}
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
          defaultViewport={{ x: cam.current.x, y: cam.current.y, zoom: cam.current.scale }}
          onInit={(api) => {
            flowApi.current = api;
            api.setViewport({ x: cam.current.x, y: cam.current.y, zoom: cam.current.scale });
          }}
          onMove={(_, v) => seen({ x: v.x, y: v.y, scale: v.zoom })}
          onMoveStart={(e) => {
            // A move of the map by the code comes with a stand-in event ({ sync: true }), not a DOM event.
            if (!(e instanceof Event)) return;
            moveFrom.current = cam.current.scale;
            moveOver.current = null;
            const el = viewport.current;
            if (step === 0 && !line && el && 'clientX' in e) {
              const r = el.getBoundingClientRect();
              const c = cam.current;
              const at = { x: ((e as MouseEvent).clientX - r.left - c.x) / c.scale, y: ((e as MouseEvent).clientY - r.top - c.y) / c.scale };
              const b = view.bands.find((x) => {
                const f = farList(x).frame;
                return at.x >= f.x && at.x <= f.x + f.width && at.y >= f.y - (FAR * 2.4) / c.scale && at.y <= f.y + f.height;
              });
              // Its top left in the window, with its title: a surface can be larger than the window at the zones.
              const [w, h] = [(size.w - 48) / STEP_SCALE[1], (size.h - size.top - 48) / STEP_SCALE[1]];
              if (b) moveOver.current = { x: b.x - 24 / STEP_SCALE[1] + Math.min(b.width + 48 / STEP_SCALE[1], w) / 2, y: b.y - (FAR_LABEL * 3) / STEP_SCALE[1] + Math.min(b.height, h) / 2 };
            }
            setMoving(true);
            // The person moves the map: the camera of a walk stops following, until Follow.
            if (walk) setFollow(false);
          }}
          onMoveEnd={() => {
            setMoving(false);
            // Far out, the grid does not change with the zoom: a zoom in goes on to the zones, a zoom out back to the grid.
            const from = moveFrom.current;
            moveFrom.current = null;
            if (from === null || line || stepOf(cam.current.scale) !== 0 || Math.abs(cam.current.scale - from) < 0.001) return;
            zoomTo(cam.current.scale > from ? 1 : 0, cam.current.scale > from ? (moveOver.current ?? undefined) : undefined);
          }}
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
            goTo.current = true;
            setSelection({ kind: 'node', id: trail[i] });
          })}
        </nav>
      )}

      <p aria-live="polite" {...stylex.props(shared.visuallyHidden)}>
        {light ? `${light.nodes.size} places lit.` : mode === 'whole' ? 'The whole map is lit.' : `Flow ${flowId}.`}
      </p>

      <Details view={view} hrefs={hrefs} target={details} onClose={() => setDetails(null)} role={role} />
      {showPanel && panelId && (
        <MapPlacePanel
          view={view}
          id={panelId}
          role={role}
          picture={hrefs?.picture}
          onHover={setHoverArcs}
          onGo={(id) => {
            setHoverArcs(null);
            goTo.current = true;
            choose(id);
          }}
          onTry={() => setTryAt(tryStart())}
          onFlow={(f) => {
            setHoverArcs(null);
            setMode(`flow:${f}`);
          }}
          onClose={() => {
            setHoverArcs(null);
            setPanelOpen(false);
          }}
        />
      )}
      {tryAt && (
        <MapTry
          key={tryAt}
          view={view}
          start={tryAt}
          flow={flowId ?? undefined}
          role={role}
          onRole={setRole}
          picture={hrefs?.picture}
          onClose={() => setTryAt(null)}
          onShow={(id) => {
            setTryAt(null);
            goTo.current = true;
            choose(id);
          }}
        />
      )}

      <BareModal open={search !== null} onClose={() => setSearch(null)} aria-label="Search the map">
        <CommandPalette
          query={search ?? ''}
          onQueryChange={setSearch}
          onClose={() => setSearch(null)}
          onSelect={(value) => {
            setSearch(null);
            goTo.current = true;
            const i = value.indexOf(':');
            const [kind, id] = [value.slice(0, i), value.slice(i + 1)];
            if (kind === 'flow') setMode(`flow:${id}`);
            else if (kind === 'door') enter(id);
            else {
              setMode((m) => (m.startsWith('flow:') ? 'lantern' : m));
              const screen = byId.get(id)?.screen;
              // A state found by name: its card shows it, and it is the selection, so the panel says what it does.
              if (screen) pickFace(screen, id);
              choose(id);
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
                // The chosen role's places first: two screens named Atletas, the trainer's one first for a trainer.
                .sort((p, q) => Number(!!role && placeRoles(q.id).includes(role)) - Number(!!role && placeRoles(p.id).includes(role)))
                .slice(0, 30)
                .map((n) => (
                  <CommandItem key={n.id} value={`node:${n.id}`} icon={n.kind === 'action' ? '•' : n.kind === 'message' ? '✉' : '▭'} meta={`${KIND_WORD[n.kind]}${surfaceTitle(n.id) ? ` · ${surfaceTitle(n.id)}` : ''}`}>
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
      // A screen with a picture for each view shows both, the intended view first (D-66).
      const both = n.pictures?.phone && n.pictures.desktop && hrefs?.picture ? ([n.view === 'phone' ? 'phone' : 'desktop', n.view === 'phone' ? 'desktop' : 'phone'] as const) : null;
      picture =
        both && hrefs?.picture ? (
          <span {...stylex.props(s.pictures)}>
            {both.map((v, i) => (
              <span key={v} {...stylex.props(s.pictureWrap, v === 'phone' ? s.phoneShot : s.desktopShot)}>
                <img src={hrefs.picture!(n.pictures![v]!)} alt={`Screenshot of ${n.title} on a ${v}`} {...stylex.props(s.picture, s.pictureFit)} />
                <Text variant="small" tone="muted">
                  {v === 'phone' ? 'Phone' : 'Desktop'}
                  {i === 0 ? ' · the view it is made for' : ''}
                </Text>
              </span>
            ))}
          </span>
        ) : n.picture && hrefs?.picture ? (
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
      if (n.kind === 'screen' || n.kind === 'state') items.push({ term: 'Made for', value: n.view === 'phone' ? 'A phone' : 'A desktop' });
      items.push({ term: 'Kind', value: n.error ? 'Error: it shows a failure' : 'Good' });
      if (n.states.length) items.push({ term: 'States', value: [n.title, ...n.states.map(title)].join(' · ') });
      // A menu line is drawn only where it goes around the cards: the details always say where the menu goes.
      const menu = [...new Set(view.arcs.filter((a) => a.menu && a.from === n.id).map((a) => `${a.name ?? title(a.to)} → ${title(a.to)}`))];
      if (menu.length) items.push({ term: 'Menu', value: menu.join(' · ') });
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
