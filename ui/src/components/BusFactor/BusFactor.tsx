import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';

export interface BusFactorProps extends HTMLAttributes<HTMLSpanElement> {
  /** People able to own the subject: owners + backups. */
  count: number;
  /** Pips drawn; counts above show as `3+`. */
  max?: number;
  /** Paint in `crit` — use when count is 1 and the subject is critical. */
  risk?: boolean;
}

/** Bus-factor meter: one pip per person who can own the subject. */
export function BusFactor({ count, max = 3, risk, className, ...rest }: BusFactorProps) {
  const label = count > max ? `${max}+` : String(count);
  return (
    <span
      role="img"
      aria-label={`Bus factor ${label}`}
      className={cx('am-bus', risk && 'am-bus--risk', className)}
      {...rest}
    >
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < count ? 'on' : undefined} />
      ))}
      <em aria-hidden>{label}</em>
    </span>
  );
}
