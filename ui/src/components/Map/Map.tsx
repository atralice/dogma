import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx.js';
import type { CriticalityLevel, FeatureStatus, SurfaceStatus } from '../../lib/schema.js';
import { Criticality } from '../Criticality/Criticality.js';
import { StatusGlyph } from '../StatusGlyph/StatusGlyph.js';
import { SubjectId } from '../SubjectId/SubjectId.js';

export interface MapCanvasProps extends HTMLAttributes<HTMLDivElement> {
  width?: number | string;
  height?: number | string;
}

/** The map ground: `canvas` with the 16px `grid-dot` grid. Children are positioned absolutely. */
export function MapCanvas({ width, height, className, style, ...rest }: MapCanvasProps) {
  return <div className={cx('am-canvas', className)} style={{ width, height, ...style }} {...rest} />;
}

export type MapNodeKind = 'surface' | 'feature' | 'zone';

export interface MapNodeProps extends Omit<HTMLAttributes<HTMLElement>, 'title' | 'onSelect'> {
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
  /** Makes the node a button. */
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
  className,
  style,
  ...rest
}: MapNodeProps) {
  const cls = cx('am-node', `am-node--${kind}`, selected && 'is-selected', dimmed && 'is-dim', className);
  const pos: CSSProperties = { left: x, top: y, width, ...style };
  const body = (
    <>
      <span className="am-node__k">
        <span className="am-node__title">{title}</span>
        <span className="am-node__glyphs">
          {criticality === 'critical' && <Criticality level="critical" hideLabel />}
          {status && <StatusGlyph status={status} hideLabel />}
        </span>
      </span>
      {subject && <SubjectId subject={subject} />}
      {meta && <span className="am-node__meta">{meta}</span>}
    </>
  );
  return onSelect ? (
    <button type="button" className={cls} style={pos} aria-pressed={selected} onClick={onSelect} {...rest}>
      {body}
    </button>
  ) : (
    <div className={cls} style={pos} {...rest}>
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

/** Edge layer; render it before the nodes inside `MapCanvas`. */
export function MapEdges({ edges, width, height }: MapEdgesProps) {
  const ordered = [...edges].sort((a, b) => Number(Boolean(a.hot)) - Number(Boolean(b.hot)));
  return (
    <svg className="am-edges" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      {ordered.map((e, i) => (
        <path key={i} className={e.hot ? 'hot' : undefined} d={edgePath(e.from, e.to)} />
      ))}
    </svg>
  );
}

/** Uppercase lane heading (`Surfaces · 4`) placed above a column of nodes. */
export function MapLane({ x, y = 0, children }: { x: number; y?: number; children: ReactNode }) {
  return (
    <span className="am-lane am-label" style={{ left: x, top: y }}>
      {children}
    </span>
  );
}
