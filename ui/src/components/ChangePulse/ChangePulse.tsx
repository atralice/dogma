import type { CSSProperties, HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';

export type PulseLevel = 0 | 1 | 2 | 3 | 4;

/** Commits → heat level: 0 · 1 · 2–3 · 4–7 · 8+. */
export function pulseLevel(commits: number): PulseLevel {
  if (commits <= 0) return 0;
  if (commits === 1) return 1;
  if (commits <= 3) return 2;
  if (commits <= 7) return 3;
  return 4;
}

export interface PulseRow {
  /** Row label, usually a zone id. */
  label: string;
  /** Commits per day, oldest first. Every row must have the same length. */
  counts: readonly number[];
}

export interface ChangePulseProps extends HTMLAttributes<HTMLDivElement> {
  rows: readonly PulseRow[];
  /** One entry per column; `null`/empty for unlabelled days. Label only a few (first, weekly, last). */
  axis?: readonly (string | null)[];
  /** Cell side in px. */
  cellSize?: number;
}

/** Change pulse heatmap: commits per zone per day. Scale is lightness, so it reads without hue. */
export function ChangePulse({ rows, axis, cellSize = 22, className, style, ...rest }: ChangePulseProps) {
  const days = rows[0]?.counts.length ?? axis?.length ?? 0;
  const grid: CSSProperties = { gridTemplateColumns: `auto repeat(${days}, ${cellSize}px)`, ...style };
  return (
    <div role="table" aria-label="Change pulse" className={cx('am-pulse', className)} style={grid} {...rest}>
      {rows.map((row) => (
        <div role="row" key={row.label} className="am-pulse__row">
          <span role="rowheader" className="am-pulse__label">
            {row.label}
          </span>
          {row.counts.map((n, i) => (
            <i
              role="cell"
              key={i}
              data-l={pulseLevel(n)}
              title={`${row.label}${axis?.[i] ? ` · ${axis[i]}` : ''}: ${n} commit${n === 1 ? '' : 's'}`}
              aria-label={`${n} commit${n === 1 ? '' : 's'}`}
            />
          ))}
        </div>
      ))}
      {axis && (
        <div className="am-pulse__row" aria-hidden>
          <span />
          {axis.map((a, i) => (
            <span key={i} className="am-pulse__axis">
              {a ?? ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** less ▢▢▢▢▢ more */
export function PulseLegend({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cx('am-pulse-legend', className)} aria-hidden {...rest}>
      less
      {([0, 1, 2, 3, 4] as const).map((l) => (
        <i key={l} data-l={l} />
      ))}
      more
    </span>
  );
}
