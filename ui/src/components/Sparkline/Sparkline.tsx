import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors } from '../../tokens/tokens.stylex.js';

export interface SparklineProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** One value per day, oldest first. */
  values: readonly number[];
  /** Trailing bars that light `accent` when non-zero. Defaults to 3. */
  recent?: number;
  /** Accessible summary; defaults to the total. */
  label?: string;
}

export const SPARK_HEIGHT = 16;
const MIN = 2;

const s = stylex.create({
  root: { display: 'inline-flex', alignItems: 'flex-end', gap: 2, height: SPARK_HEIGHT, verticalAlign: 'middle' },
  bar: { display: 'block', width: 4, borderRadius: 1, backgroundColor: colors.lineStrong },
  hot: { backgroundColor: colors.accent },
  height: (height: number) => ({ height }),
});

/** Bar height for a value: zero is a 2px stub, anything else scales to the row's max (at least 4px). */
export function sparkHeight(value: number, max: number): number {
  return value > 0 ? Math.max(MIN + 2, Math.round((value / Math.max(1, max)) * SPARK_HEIGHT)) : MIN;
}

/** Tiny commit sparkline for table rows. Neutral bars, recent activity in `accent`. */
export function Sparkline({ values, recent = 3, label, xstyle, className, style, ...rest }: SparklineProps) {
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <span role="img" aria-label={label ?? `${total} commits in ${values.length} days`} {...rest} {...sx([s.root, xstyle], className, style)}>
      {values.map((v, i) => {
        const hot = v > 0 && i >= values.length - recent;
        return <i key={i} data-hot={hot || undefined} {...stylex.props(s.bar, hot && s.hot, s.height(sparkHeight(v, max)))} />;
      })}
    </span>
  );
}
