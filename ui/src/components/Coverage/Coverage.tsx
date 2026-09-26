import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes, ReactNode } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, space } from '../../tokens/tokens.stylex.js';

export interface CoverageProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** People who recorded `map explain` for the subject. */
  explained: number;
  /** People who touched it (commits, reviews). */
  touched: number;
  /** Denominator — people expected to understand it. `0` means not applicable (—). */
  total: number;
  /** Switch to `crit`: a critical subject under its required coverage. */
  low?: boolean;
  /** Extra text after the fraction, e.g. `explained`. */
  suffix?: ReactNode;
}

const s = stylex.create({
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.s2,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.inkMuted,
    whiteSpace: 'nowrap',
  },
  low: { color: colors.crit },
  track: {
    position: 'relative',
    flexShrink: 0,
    width: 72,
    height: 6,
    overflow: 'hidden',
    borderRadius: 1,
    backgroundColor: colors.pulse0,
  },
  bar: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  width: (width: string) => ({ width }),
  touched: { backgroundColor: colors.lineStrong },
  explained: { backgroundColor: colors.inkMuted },
  explainedLow: { backgroundColor: colors.crit },
});

const pct = (n: number, total: number) => `${Math.min(100, Math.max(0, (n / total) * 100))}%`;

/** Explained vs touched coverage. The bar is a glance; the printed fraction is the fact. */
export function Coverage({ explained, touched, total, low, suffix, xstyle, className, style, ...rest }: CoverageProps) {
  const applicable = total > 0;
  return (
    <span {...rest} {...sx([s.root, low && s.low, xstyle], className, style)}>
      <span
        role="img"
        aria-label={applicable ? `${explained} of ${total} explained, ${touched} of ${total} touched` : 'Not applicable'}
        {...stylex.props(s.track)}
      >
        {applicable && (
          <>
            <span data-part="touched" {...stylex.props(s.bar, s.touched, s.width(pct(touched, total)))} />
            <span data-part="explained" {...stylex.props(s.bar, s.explained, low && s.explainedLow, s.width(pct(explained, total)))} />
          </>
        )}
      </span>
      <span aria-hidden>{applicable ? `${explained}/${total}` : '—'}</span>
      {suffix && <span>{suffix}</span>}
    </span>
  );
}

