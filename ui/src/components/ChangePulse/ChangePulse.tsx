import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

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
  /** Row label, usually a module id. */
  label: string;
  /** Commits per day, oldest first. Every row must have the same length. */
  counts: readonly number[];
}

export interface ChangePulseProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'>, StyleProps {
  rows: readonly PulseRow[];
  /** One entry per column; `null`/empty for unlabelled days. Label only a few (first, weekly, last). */
  axis?: readonly (string | null)[];
  /** Cell side in px. */
  cellSize?: number;
}

const s = stylex.create({
  grid: { display: 'grid', gap: 3, alignItems: 'center' },
  columns: (days: number, cell: number) => ({ gridTemplateColumns: `auto repeat(${days}, ${cell}px)` }),
  row: { display: 'contents' },
  label: { paddingRight: space.s3, fontFamily: fonts.mono, fontSize: 12, color: colors.inkMuted, whiteSpace: 'nowrap' },
  axis: { fontFamily: fonts.mono, fontSize: 10, color: colors.inkFaint, textAlign: 'center' },
  cell: { display: 'block', aspectRatio: '1', borderRadius: radius.xs },
  legend: { display: 'inline-flex', alignItems: 'center', gap: 3, fontFamily: fonts.mono, fontSize: 10.5, color: colors.inkFaint },
  swatch: { width: 10 },
});

/** Fill per level: a lightness ramp, so the scale reads without hue. */
export const pulseFill = stylex.create({
  0: { backgroundColor: colors.pulse0 },
  1: { backgroundColor: colors.pulse1 },
  2: { backgroundColor: colors.pulse2 },
  3: { backgroundColor: colors.pulse3 },
  4: { backgroundColor: colors.pulse4 },
});

const plural = (n: number) => `${n} commit${n === 1 ? '' : 's'}`;

/** Change pulse heatmap: commits per module per day. */
export function ChangePulse({ rows, axis, cellSize = 22, xstyle, className, style, ...rest }: ChangePulseProps) {
  const days = rows[0]?.counts.length ?? axis?.length ?? 0;
  return (
    <div role="table" aria-label="Change pulse" {...rest} {...sx([s.grid, s.columns(days, cellSize), xstyle], className, style)}>
      {rows.map((row) => (
        <div role="row" key={row.label} {...stylex.props(s.row)}>
          <span role="rowheader" {...stylex.props(s.label)}>
            {row.label}
          </span>
          {row.counts.map((n, i) => {
            const level = pulseLevel(n);
            return (
              <i
                role="cell"
                key={i}
                data-level={level}
                title={`${row.label}${axis?.[i] ? ` · ${axis[i]}` : ''}: ${plural(n)}`}
                aria-label={plural(n)}
                {...stylex.props(s.cell, pulseFill[level])}
              />
            );
          })}
        </div>
      ))}
      {axis && (
        <div aria-hidden {...stylex.props(s.row)}>
          <span />
          {axis.map((a, i) => (
            <span key={i} {...stylex.props(s.axis)}>
              {a ?? ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** less ▢▢▢▢▢ more */
export function PulseLegend({ xstyle, className, style, ...rest }: Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'> & StyleProps) {
  return (
    <span aria-hidden {...rest} {...sx([s.legend, xstyle], className, style)}>
      less
      {([0, 1, 2, 3, 4] as const).map((l) => (
        <i key={l} {...stylex.props(s.cell, s.swatch, pulseFill[l])} />
      ))}
      more
    </span>
  );
}
