import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';

export interface SparklineProps extends HTMLAttributes<HTMLSpanElement> {
  /** One value per day, oldest first. */
  values: readonly number[];
  /** Trailing bars that light `accent` when non-zero. Defaults to 3. */
  recent?: number;
  /** Accessible summary; defaults to the total. */
  label?: string;
}

const HEIGHT = 16;
const MIN = 2;

/** Tiny commit sparkline for table rows. Neutral bars, recent activity in `accent`. */
export function Sparkline({ values, recent = 3, label, className, ...rest }: SparklineProps) {
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <span
      role="img"
      aria-label={label ?? `${total} commits in ${values.length} days`}
      className={cx('am-spark', className)}
      {...rest}
    >
      {values.map((v, i) => (
        <i
          key={i}
          className={v > 0 && i >= values.length - recent ? 'hot' : undefined}
          style={{ height: v > 0 ? Math.max(MIN + 2, Math.round((v / max) * HEIGHT)) : MIN }}
        />
      ))}
    </span>
  );
}
