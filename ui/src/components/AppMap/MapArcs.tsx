import * as stylex from '@stylexjs/stylex';
import { useState, type ReactNode } from 'react';
import { stop } from '../../lib/stop.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import type { Point } from '../Map/Map.js';
import { curveOf } from './geometry.js';

// The ways between places (sheet 3). The width follows the weight of the control. A move is solid, a side effect is
// dotted, an error arc is orange and dashed, a locked arc is dashed and grey, Back and the clock are dotted. The name
// of an arc has the look of its control: this is how a person reads which control it is. With a screenshot of the
// control, the name is that screenshot.


/** The look of a line. `ink` is a lit arc; `accent` is on the selection; `crit` lands on an error; `faint` is locked or a menu arc; `menu` is a menu line, half seen, lit or not. */
export type ArcTone = 'ink' | 'muted' | 'accent' | 'crit' | 'faint' | 'menu';
export type ArcDash = 'solid' | 'dashed' | 'dotted';

export interface MapArc {
  id: string;
  /** Two or more points: the line goes through them in a smooth curve. */
  points: readonly Point[];
  /** Stroke width in px. `arcWidth(weight)` gives it from the weight of the control. */
  width: number;
  tone?: ArcTone;
  dash?: ArcDash;
  lit?: boolean;
  /** An arrowhead at the end. Default true. */
  arrow?: boolean;
  /** An arrowhead at the start too: the line goes both ways. */
  arrowStart?: boolean;
  /** Read by screen readers and used as the tooltip. */
  label?: string;
  /** A two-point line leaves and arrives up and down. Default: by its slope. */
  vertical?: boolean;
  /** Straight pieces with round corners, through the points, in place of a smooth curve. */
  square?: boolean;
  /** The size of the arrowhead. Default: by the width. */
  head?: number;
}

/** The stroke width for a weight on the control scale (cta 10 … faint link 1.5). The system starts an arc with no weight. */
export const arcWidth = (weight: number | null | undefined) => (weight == null ? 2 : Math.round((0.9 + weight * 0.36) * 10) / 10);

/** A smooth path through the points: a horizontal cubic for two points, Catmull-Rom for more. With the end and its direction. */
export function arcPath(p: readonly Point[], vertical = false, square = false, round = 0): { d: string; end: Point; angle: number } {
  if (p.length < 2) return { d: '', end: p[0] ?? { x: 0, y: 0 }, angle: 0 };
  if (square) {
    // Each corner is cut by a quarter curve, as large as the pieces on each side of it let it be.
    let d = `M${p[0].x} ${p[0].y}`;
    for (let i = 1; i < p.length - 1; i++) {
      const [a, c, b] = [p[i - 1], p[i], p[i + 1]];
      const [la, lb] = [Math.hypot(c.x - a.x, c.y - a.y), Math.hypot(b.x - c.x, b.y - c.y)];
      const r = Math.min(round, la / 2, lb / 2);
      const [ia, ib] = [la ? r / la : 0, lb ? r / lb : 0];
      d += ` L${c.x - (c.x - a.x) * ia} ${c.y - (c.y - a.y) * ia} Q${c.x} ${c.y} ${c.x + (b.x - c.x) * ib} ${c.y + (b.y - c.y) * ib}`;
    }
    const [prev, end] = [p[p.length - 2], p[p.length - 1]];
    return { d: d + ` L${end.x} ${end.y}`, end, angle: Math.atan2(end.y - prev.y, end.x - prev.x) };
  }
  const pieces = curveOf(p, vertical);
  const d = `M${p[0].x} ${p[0].y}` + pieces.map(([, c1, c2, e]) => ` C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${e.x} ${e.y}`).join('');
  const [a, b] = [p[0], p[p.length - 1]];
  if (p.length === 2) {
    // Level or upright at its end, as the curve comes in.
    const up = vertical || Math.abs(b.y - a.y) > Math.abs(b.x - a.x) * 1.4;
    return { d, end: b, angle: up ? (b.y >= a.y ? Math.PI / 2 : -Math.PI / 2) : b.x >= a.x ? 0 : Math.PI };
  }
  const prev = p[p.length - 2];
  return { d, end: b, angle: Math.atan2(b.y - prev.y, b.x - prev.x) };
}

/** A point at `t` (0…1) along a polyline, for a label or a dot. */
export function pointAlong(points: readonly Point[], t: number): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  const segs = points.slice(1).map((q, i) => ({ a: points[i], b: q, len: Math.hypot(q.x - points[i].x, q.y - points[i].y) }));
  const total = segs.reduce((n, sg) => n + sg.len, 0);
  let left = total * t;
  for (const sg of segs) {
    if (left <= sg.len) {
      const k = sg.len ? left / sg.len : 0;
      return { x: sg.a.x + (sg.b.x - sg.a.x) * k, y: sg.a.y + (sg.b.y - sg.a.y) * k };
    }
    left -= sg.len;
  }
  return points[points.length - 1];
}

const s = stylex.create({
  svg: { position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' },
  line: { fill: 'none', strokeLinecap: 'round', transitionProperty: 'opacity, stroke', transitionDuration: '160ms' },
  ink: { stroke: colors.ink },
  // A way into the selection, or near it: it shows, a step back from the selection's own ways.
  muted: { stroke: colors.inkMuted },
  accent: { stroke: colors.accent },
  crit: { stroke: colors.crit },
  faint: { stroke: colors.inkFaint },
  menu: { stroke: colors.inkFaint, opacity: 0.35 },
  headInk: { fill: colors.ink },
  headMuted: { fill: colors.inkMuted },
  headAccent: { fill: colors.accent },
  headCrit: { fill: colors.crit },
  headFaint: { fill: colors.inkFaint },
  dashed: { strokeDasharray: '7 5', strokeLinecap: 'butt' },
  dotted: { strokeDasharray: '0.1 5' },
  dark: { opacity: 0.22 },
  hit: { fill: 'none', stroke: 'transparent', strokeWidth: 14, pointerEvents: 'stroke', cursor: 'pointer' },
});

const TONE = { ink: [s.ink, s.headInk], muted: [s.muted, s.headMuted], accent: [s.accent, s.headAccent], crit: [s.crit, s.headCrit], faint: [s.faint, s.headFaint], menu: [s.menu, s.headFaint] } as const;

export interface MapArcsProps extends StyleProps {
  arcs: readonly MapArc[];
  width: number;
  height: number;
  onSelect?: (id: string) => void;
  /** Double-click on an arc with no dot: its details. */
  onOpen?: (id: string) => void;
}

/** The line layer. Render it before the nodes; selected arcs draw last, on top. */
export function MapArcs({ arcs, width, height, onSelect, onOpen, xstyle, className, style }: MapArcsProps) {
  const order = (a: MapArc) => (a.tone === 'accent' ? 2 : a.lit === false ? 0 : 1);
  const sorted = [...arcs].sort((a, b) => order(a) - order(b));
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} {...sx([s.svg, xstyle], className, style)}>
      {sorted.map(a => {
        const { d, end, angle } = arcPath(a.points, a.vertical, a.square, (a.head ?? 0) * 1.4);
        const [line, head] = TONE[a.tone ?? 'ink'];
        const size = a.head ?? 6 + a.width * 1.1;
        const tipAt = (e: Point, an: number) => `M${e.x} ${e.y} L${e.x - size * Math.cos(an - 0.45)} ${e.y - size * Math.sin(an - 0.45)} L${e.x - size * Math.cos(an + 0.45)} ${e.y - size * Math.sin(an + 0.45)} Z`;
        const tip = tipAt(end, angle);
        const [p0, p1] = [a.points[0], a.points[1]];
        return (
          <g key={a.id} data-arc={a.id} data-tone={a.tone ?? 'ink'} data-dash={a.dash ?? 'solid'} data-lit={a.lit === false ? 'false' : 'true'}>
            <path d={d} strokeWidth={a.width} {...stylex.props(s.line, line, a.dash === 'dashed' && s.dashed, a.dash === 'dotted' && s.dotted, a.lit === false && s.dark)} />
            {a.arrow !== false && <path d={tip} {...stylex.props(head, a.lit === false && s.dark)} />}
            {a.arrowStart && p1 && <path d={tipAt(p0, Math.atan2(p0.y - p1.y, p0.x - p1.x))} {...stylex.props(head, a.lit === false && s.dark)} />}
            {onSelect && (
              <path
                d={d}
                onClick={stop(() => onSelect(a.id))}
                onDoubleClick={stop(() => onOpen?.(a.id))}
                {...stylex.props(s.hit)}
              >
                {a.label && <title>{a.label}</title>}
              </path>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export type ArcControl = 'cta' | 'button' | 'row' | 'plain' | 'strong-link' | 'link' | 'faint-link';

const l = stylex.create({
  root: {
    position: 'absolute',
    transform: 'translate(-50%, -50%)',
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 0,
    boxSizing: 'border-box',
    // As wide as the map keeps room for a name (nameWidth): a longer name ends in an ellipsis.
    maxWidth: 220,
    paddingBlock: 2,
    paddingInline: space.s2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'transparent',
    backgroundColor: colors.canvas,
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 12.5,
    lineHeight: '18px',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
    transitionProperty: 'opacity',
    transitionDuration: '160ms',
  },
  at: (left: number, top: number) => ({ left, top }),
  // Cut at the edge of the pill, with an ellipsis: a long name must not spill over the dot beside it.
  text: { display: 'block', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' },
  cta: { backgroundColor: colors.accent, color: colors.onAccent, fontWeight: 600, borderRadius: radius.md, paddingInline: 10 },
  button: { backgroundColor: colors.panel, borderColor: colors.inkMuted, borderRadius: radius.md, paddingInline: 10 },
  row: { backgroundColor: colors.raised, borderColor: colors.line, borderRadius: radius.full, paddingInline: 10 },
  plain: { backgroundColor: colors.panel, borderColor: colors.lineStrong, borderRadius: radius.full },
  strongLink: { fontWeight: 600, textDecorationLine: 'underline', textUnderlineOffset: 3 },
  link: { color: colors.inkMuted, textDecorationLine: 'underline', textUnderlineOffset: 3, textDecorationColor: colors.inkFaint },
  faintLink: { color: colors.inkFaint, fontSize: 11.5 },
  system: { color: colors.inkMuted, borderColor: colors.lineStrong, borderStyle: 'dashed', borderRadius: radius.full },
  locked: { color: colors.inkFaint, backgroundColor: colors.canvas, borderColor: colors.lineStrong, borderStyle: 'dashed', borderRadius: radius.full, fontWeight: 400, textDecorationLine: 'none' },
  error: { borderColor: colors.crit },
  selected: { boxShadow: `0 0 0 3px ${colors.accentWash}` },
  dark: { opacity: 0.25 },
  // The screenshot of the control is its own look: no pill around it (D-61).
  // A thin edge: a control on a white page would melt into a light map.
  // The screenshot of the control (D-61), in one quiet frame for all: a hairline and a little room, so pictures of
  // different pages read as one kind of thing on the map.
  pictured: { padding: 2, backgroundColor: colors.panel, borderColor: colors.line, borderRadius: 6, overflow: 'hidden' },
  // A wide control (a full-width button) keeps its middle, where its text is.
  // At most 120 wide and a little dim: a wide white button must not be the brightest thing on the map.
  // Dimmed until it matters: a white button on the page must not outshine the selected card.
  shot: { display: 'block', height: 24, width: 'auto', maxWidth: 120, objectFit: 'cover', borderRadius: 4, filter: { default: 'brightness(0.75)', ':hover': 'none' } },
  shotSelected: { filter: 'none' },
  // At most as wide as the room for the name, cut to its middle: a wide button keeps the size of its text, not its sides.
  // Never wider than its own size: a small icon button stays small.
  shotWidth: (w: number) => ({ maxWidth: Math.min(w, 120), objectFit: 'cover', objectPosition: 'center' }),
  // The note gives way first: what the screen shows always reads.
  note: { flexShrink: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', paddingInline: 4, fontSize: 10.5, fontWeight: 400, color: colors.inkMuted, whiteSpace: 'nowrap' },
  keep: { flexShrink: 0 },
  line: { display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, maxWidth: '100%' },
  // A long form wraps in the pill: the root does not wrap, so this line must. It has its own ink and ground: under a
  // filled button or a screenshot, the color of the control would not read on the map.
  needs: {
    display: 'block',
    marginTop: 2,
    paddingInline: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.canvas,
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: '15px',
    fontWeight: 400,
    whiteSpace: 'normal',
    textAlign: 'center',
  },
});

export interface ArcLabelProps extends StyleProps {
  name: ReactNode;
  /** What tells this control apart from a like one on the same screen, shown small beside it. */
  note?: string;
  /** The control that holds the arc; none: the system starts it. */
  control?: ArcControl;
  x: number;
  y: number;
  /** What the arc needs, with no values: this is how the map shows a form. A selected arc lists them under its name. */
  inputs?: readonly string[];
  /** The address of a screenshot of the control. The label shows it in place of the name. */
  picture?: string;
  /** The widest the screenshot may be: the room the map keeps for the name. */
  pictureWidth?: number;
  /** The pointer's role does not have the node it lands on. */
  locked?: boolean;
  error?: boolean;
  /** A side effect: dotted, in a dashed pill. */
  sideEffect?: boolean;
  lit?: boolean;
  selected?: boolean;
  /** Plain words for screen readers. */
  label: string;
  onSelect?: () => void;
  onOpen?: () => void;
  onDetails?: () => void;
}

const CONTROL_STYLE = { cta: l.cta, button: l.button, row: l.row, plain: l.plain, 'strong-link': l.strongLink, link: l.link, 'faint-link': l.faintLink } as const;

/** The name of an arc, in the look of its control, at the middle of its line. */
export function ArcLabel({ name, note, control, x, y, inputs = [], picture, pictureWidth, locked, error, sideEffect, lit = true, selected, label, onSelect, onOpen, onDetails, xstyle, className, style }: ArcLabelProps) {
  // A screenshot that does not load gives the label its pill back.
  const [broken, setBroken] = useState<string>();
  const shot = picture && picture !== broken ? picture : undefined;
  const look = locked ? l.locked : sideEffect || !control ? l.system : CONTROL_STYLE[control];
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={selected ?? false}
      data-control={control ?? 'system'}
      data-lit={lit ? 'true' : 'false'}
      data-locked={locked || undefined}
      onClick={stop(() => (selected && onDetails ? onDetails() : onSelect?.()))}
      onDoubleClick={stop(onOpen)}
      {...sx([l.root, l.at(x, y), look, !!shot && l.pictured, error && !locked && l.error, selected && l.selected, !lit && l.dark, shared.focusRing, xstyle], className, style)}
    >
      <span {...stylex.props(l.line)}>
        {locked && <span aria-hidden>🔒︎</span>}
        {shot ? (
          <img src={shot} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(shot)} {...stylex.props(l.shot, pictureWidth !== undefined && l.shotWidth(pictureWidth), selected && l.shotSelected)} />
        ) : (
          <span {...stylex.props(l.text, !!note && l.keep)}>{name}</span>
        )}
        {note && <span {...stylex.props(l.note)}>{note}</span>}
      </span>
      {selected && inputs.length > 0 && <span {...stylex.props(l.needs)}>needs {inputs.join(', ')}</span>}
    </button>
  );
}
