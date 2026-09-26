import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx.js';

export interface CoverageProps extends HTMLAttributes<HTMLSpanElement> {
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

const pct = (n: number, total: number) => `${Math.min(100, Math.max(0, (n / total) * 100))}%`;

/** Explained vs touched coverage. The bar is a glance; the printed fraction is the fact. */
export function Coverage({ explained, touched, total, low, suffix, className, ...rest }: CoverageProps) {
  const applicable = total > 0;
  return (
    <span className={cx('am-cov', low && 'am-cov--low', className)} {...rest}>
      <span
        className="am-cov__track"
        role="img"
        aria-label={
          applicable ? `${explained} of ${total} explained, ${touched} of ${total} touched` : 'Not applicable'
        }
      >
        {applicable && (
          <>
            <span className="am-cov__touched" style={{ width: pct(touched, total) }} />
            <span className="am-cov__explained" style={{ width: pct(explained, total) }} />
          </>
        )}
      </span>
      <span aria-hidden>{applicable ? `${explained}/${total}` : '—'}</span>
      {suffix && <span>{suffix}</span>}
    </span>
  );
}
