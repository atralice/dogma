import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';
import type { CriticalityLevel } from '../../lib/schema.js';

export interface CriticalityProps extends HTMLAttributes<HTMLSpanElement> {
  level: CriticalityLevel;
  /** Glyph only, for map nodes. */
  hideLabel?: boolean;
}

/** Criticality from `criticality.yaml`: critical ▲ (crit) · standard ■ · experimental ◇ dashed. */
export function Criticality({ level, hideLabel, className, ...rest }: CriticalityProps) {
  return (
    <span
      className={cx('am-crit', `am-crit--${level}`, className)}
      title={hideLabel ? level : undefined}
      {...rest}
    >
      {hideLabel ? <span className="am-visually-hidden">{level}</span> : level}
    </span>
  );
}
