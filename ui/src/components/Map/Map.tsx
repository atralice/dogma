import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes, ReactNode } from 'react';
import type { CriticalityLevel, FeatureStatus, SurfaceStatus } from '../../lib/schema.js';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import { Criticality } from '../Criticality/Criticality.js';
import { StatusGlyph } from '../StatusGlyph/StatusGlyph.js';
import { SubjectId } from '../SubjectId/SubjectId.js';

const s = stylex.create({
  canvas: {
    position: 'relative',
    backgroundColor: colors.canvas,
    backgroundImage: `radial-gradient(${colors.gridDot} 1px, transparent 1.2px)`,
    backgroundSize: '16px 16px',
  },
  size: (width: number | string | undefined, height: number | string | undefined) => ({ width, height }),
  node: {
    position: 'absolute',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    boxSizing: 'border-box',
    paddingBlock: space.s2,
    paddingInline: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel,
    fontFamily: fonts.sans,
    fontSize: 12.5,
    lineHeight: '17px',
    color: colors.ink,
    textAlign: 'left',
    opacity: 1,
    transitionProperty: 'opacity, border-color',
    transitionDuration: '120ms',
  },
  place: (left: number, top: number, width: number) => ({ left, top, width }),
  button: { cursor: 'pointer', borderColor: { default: colors.lineStrong, ':hover': colors.controlBorder } },
  surface: { borderRadius: radius.md, backgroundColor: colors.raised },
  zone: { borderStyle: 'dashed', backgroundColor: colors.canvas, fontFamily: fonts.mono, fontSize: 12 },
  selected: {
    borderColor: { default: colors.accent, ':hover': colors.accent },
    // Wash over the node's own fill: accentWash is translucent and edges run behind nodes.
    backgroundImage: `linear-gradient(${colors.accentWash}, ${colors.accentWash})`,
  },
  dimmed: { opacity: { default: 0.45, ':hover': 0.8 } },
  head: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: space.s2 },
  title: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 },
  titleSurface: { fontWeight: 600 },
  titleZone: { fontWeight: 400 },
  glyphs: { display: 'inline-flex', alignItems: 'center', gap: space.s2, flexShrink: 0 },
  meta: { fontSize: 11, color: colors.inkFaint },
  sid: { overflow: 'hidden', textOverflow: 'ellipsis' },
  edges: { position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' },
  edge: { fill: 'none', stroke: colors.lineStrong, strokeWidth: 1 },
  hot: { stroke: colors.accent, strokeWidth: 1.5 },
  lane: { position: 'absolute', whiteSpace: 'nowrap' },
  at: (left: number, top: number) => ({ left, top }),
});

export interface MapCanvasProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'>, StyleProps {
  width?: number | string;
  height?: number | string;
}

/** The map ground: `canvas` with the 16px `grid-dot` grid. Children are positioned absolutely. */
export function MapCanvas({ width, height, xstyle, className, style, ...rest }: MapCanvasProps) {
  return <div {...rest} {...sx([s.canvas, s.size(width, height), xstyle], className, style)} />;
}

export type MapNodeKind = 'surface' | 'feature' | 'zone';

export interface MapNodeProps extends Omit<HTMLAttributes<HTMLElement>, 'title' | 'onSelect' | 'className' | 'style'>, StyleProps {
  /** Kind is shape, never colour: surface raised + bold, feature plain, zone dashed + mono. */
  kind: MapNodeKind;
  title: ReactNode;
  /** Full subject for surfaces/features (`feature:map-pack`). */
  subject?: string;
  /** Second line for zones, e.g. the zone kind (`package`). */
  meta?: ReactNode;
  status?: FeatureStatus | SurfaceStatus;
  criticality?: CriticalityLevel;
  selected?: boolean;
  /** Unrelated to the current selection. */
  dimmed?: boolean;
  x: number;
  y: number;
  width?: number;
  /** Makes the node a button (`aria-pressed` reflects `selected`). */
  onSelect?: () => void;
}

export function MapNode({
  kind,
  title,
  subject,
  meta,
  status,
  criticality,
  selected,
  dimmed,
  x,
  y,
  width = 180,
  onSelect,
  xstyle,
  className,
  style,
  ...rest
}: MapNodeProps) {
  const styles = sx(
    [
      s.node,
      s.place(x, y, width),
      kind === 'surface' && s.surface,
      kind === 'zone' && s.zone,
      onSelect && s.button,
      onSelect && shared.focusRing,
      selected && s.selected,
      dimmed && s.dimmed,
      xstyle,
    ],
    className,
    style,
  );
  const body = (
    <>
      <span {...stylex.props(s.head)}>
        <span {...stylex.props(s.title, kind === 'surface' && s.titleSurface, kind === 'zone' && s.titleZone)}>{title}</span>
        <span {...stylex.props(s.glyphs)}>
          {criticality === 'critical' && <Criticality level="critical" hideLabel />}
          {status && <StatusGlyph status={status} hideLabel />}
        </span>
      </span>
      {subject && <SubjectId subject={subject} xstyle={s.sid} />}
      {meta && <span {...stylex.props(s.meta)}>{meta}</span>}
    </>
  );
  const data = { 'data-kind': kind, 'data-selected': selected || undefined, 'data-dimmed': dimmed || undefined };
  return onSelect ? (
    <button type="button" aria-pressed={selected ?? false} onClick={onSelect} {...data} {...rest} {...styles}>
      {body}
    </button>
  ) : (
    <div {...data} {...rest} {...styles}>
      {body}
    </div>
  );
}

export interface Point {
  x: number;
  y: number;
}

export interface MapEdge {
  from: Point;
  to: Point;
  /** On the selection's path: `accent`, drawn above the rest. */
  hot?: boolean;
}

/** Horizontal cubic bezier between two points: the only edge shape on the map. */
export function edgePath(from: Point, to: Point): string {
  const mx = (from.x + to.x) / 2;
  return `M${from.x} ${from.y} C${mx} ${from.y} ${mx} ${to.y} ${to.x} ${to.y}`;
}

export interface MapEdgesProps {
  edges: readonly MapEdge[];
  width: number;
  height: number;
}

/** Edge layer; render it before the nodes inside `MapCanvas`. Hot edges are drawn last, on top. */
export function MapEdges({ edges, width, height }: MapEdgesProps) {
  const ordered = [...edges].sort((a, b) => Number(Boolean(a.hot)) - Number(Boolean(b.hot)));
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden {...stylex.props(s.edges)}>
      {ordered.map((e, i) => (
        <path key={i} data-hot={e.hot || undefined} d={edgePath(e.from, e.to)} {...stylex.props(s.edge, e.hot && s.hot)} />
      ))}
    </svg>
  );
}

/** Uppercase lane heading (`Surfaces · 4`) placed above a column of nodes. */
export function MapLane({ x, y = 0, children }: { x: number; y?: number; children: ReactNode }) {
  return <span {...stylex.props(text.label, s.lane, s.at(x, y))}>{children}</span>;
}
