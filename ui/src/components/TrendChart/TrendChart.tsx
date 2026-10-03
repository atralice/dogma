import * as stylex from '@stylexjs/stylex';
import { useId, useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent } from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, space } from '../../tokens/tokens.stylex.js';

export interface TrendPoint {
  /** ISO 8601 date or date-time. */
  at: string;
  value: number;
}

export interface TrendChartProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'>, StyleProps {
  /** Oldest first. The value holds until the next point (a step), as a count does between changes. */
  points: readonly TrendPoint[];
  /** What the value is, for the accessible name and the readout: `Features`. */
  label: string;
  /** Plot height in px. The width fills the container. */
  height?: number;
}

const W = 300;
const PAD = 3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const s = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.s1,
    minWidth: 0,
  },
  svg: {
    display: 'block',
    width: '100%',
    overflow: 'visible',
    touchAction: 'none',
    borderRadius: 2,
  },
  height: (h: number) => ({ height: h }),
  area: { fill: colors.accentWash },
  line: {
    fill: 'none',
    stroke: colors.inkMuted,
    strokeWidth: 2,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
  },
  base: { stroke: colors.line, strokeWidth: 1 },
  cross: { stroke: colors.lineStrong, strokeWidth: 1 },
  plot: { position: 'relative' },
  // An HTML dot, so it stays round while the SVG stretches to the width.
  dot: {
    position: 'absolute',
    width: 8,
    height: 8,
    marginLeft: -4,
    marginTop: -4,
    borderRadius: '50%',
    backgroundColor: colors.accent,
    outlineWidth: 2,
    outlineStyle: 'solid',
    outlineColor: colors.panel,
    pointerEvents: 'none',
  },
  pos: (left: number, top: number) => ({ left: `${left}%`, top: `${top}%` }),
  readout: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: space.s2,
    color: colors.inkFaint,
    whiteSpace: 'nowrap',
  },
  value: { color: colors.ink },
});

/** `2026-10-02T…` → `Oct 2`. Read in UTC, so the label does not move with the viewer's time zone. */
function shortDate(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/**
 * Step-area chart of one count over time, for a small multiple. The line is neutral; the current
 * point is the one accent. Hover, touch or arrow keys move a crosshair and the readout under it.
 */
export function TrendChart({ points, label, height = 48, xstyle, className, style, ...rest }: TrendChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  if (points.length === 0) return null;

  const times = points.map((p) => new Date(p.at).getTime());
  const t0 = times[0];
  const span = times[times.length - 1] - t0;
  // With no time span (all on one day, or bad dates), place points evenly.
  const x = (i: number) => PAD + (W - 2 * PAD) * (points.length === 1 ? 1 : span > 0 ? (times[i] - t0) / span : i / (points.length - 1));
  const values = points.map((p) => p.value);
  const max = Math.max(1, ...values);
  const y = (v: number) => height - PAD - (height - 2 * PAD) * (v / max);

  // Step after: hold each value until the next point.
  let line = `M${x(0)},${y(values[0])}`;
  for (let i = 1; i < points.length; i++) line += `H${x(i)}V${y(values[i])}`;
  if (points.length === 1) line = `M${PAD},${y(values[0])}H${x(0)}`;
  const area = `${line}V${height - PAD}H${points.length === 1 ? PAD : x(0)}Z`;

  const last = points.length - 1;
  const shown = active ?? last;

  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / Math.max(1, box.width)) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setActive(best);
  };
  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = {
      ArrowLeft: -1,
      ArrowRight: 1,
      Home: -Infinity,
      End: Infinity,
    }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    setActive(Math.min(last, Math.max(0, (active ?? last) + step)));
  };

  const first = points[0];
  return (
    <div {...rest} {...sx([s.root, xstyle], className, style)}>
      <div {...stylex.props(s.plot)}>
        <svg
          viewBox={`0 0 ${W} ${height}`}
          preserveAspectRatio="none"
          role="img"
          tabIndex={0}
          aria-labelledby={titleId}
          onPointerMove={nearest}
          onPointerDown={nearest}
          onPointerLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
          data-points={points.length}
          {...stylex.props(s.svg, s.height(height), shared.focusRingInset)}
        >
          <title id={titleId}>{`${label}: ${values.join(', ')}, from ${shortDate(first.at)} to ${shortDate(points[last].at)}`}</title>
          <path d={area} {...stylex.props(s.area)} />
          <line x1={0} x2={W} y1={height - PAD} y2={height - PAD} vectorEffect="non-scaling-stroke" {...stylex.props(s.base)} />
          <path d={line} vectorEffect="non-scaling-stroke" {...stylex.props(s.line)} />
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={0} y2={height} vectorEffect="non-scaling-stroke" data-crosshair {...stylex.props(s.cross)} />
          )}
        </svg>
        <span aria-hidden data-dot={shown} {...stylex.props(s.dot, s.pos((x(shown) / W) * 100, (y(values[shown]) / height) * 100))} />
      </div>
      <div {...stylex.props(text.data, s.readout)} aria-live="polite">
        <span>{active === null ? `since ${shortDate(first.at)}` : shortDate(points[shown].at)}</span>
        <span {...stylex.props(s.value)}>{active === null ? '' : `${values[shown]}`}</span>
      </div>
    </div>
  );
}
