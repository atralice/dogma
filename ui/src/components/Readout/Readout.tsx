import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx.js';

export type ReadoutSegmentTone = 'neutral' | 'accent' | 'pending' | 'confirmed' | 'crit';

export interface ReadoutSegment {
  /** Relative size; segments are laid out with `flex-grow`. */
  value: number;
  tone?: ReadoutSegmentTone;
  /** For assistive tech, e.g. `3 building`. */
  label?: string;
}

export interface ReadoutProps extends HTMLAttributes<HTMLDivElement> {
  label: ReactNode;
  value: ReactNode;
  /** Unit or denominator set small beside the value: `/ 15`, `tok`. */
  unit?: ReactNode;
  description?: ReactNode;
  /** Composition bar under the value. */
  segments?: readonly ReadoutSegment[];
  /** Paint the value `crit` — only when the number itself is the problem. */
  tone?: 'default' | 'crit';
}

/** A labelled number. Lay several out in a `ReadoutStrip`, never in cards. */
export function Readout({ label, value, unit, description, segments, tone = 'default', className, ...rest }: ReadoutProps) {
  return (
    <div className={cx('am-readout', tone === 'crit' && 'am-readout--crit', className)} {...rest}>
      <span className="am-label">{label}</span>
      <div className="am-readout__v">
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {segments && segments.length > 0 && (
        <div
          className="am-readout__bar"
          {...(segments.some((s) => s.label)
            ? { role: 'img', 'aria-label': segments.map((s) => s.label).filter(Boolean).join(', ') }
            : { 'aria-hidden': true })}
        >
          {segments.map((s, i) => (
            <span key={i} className={`am-seg--${s.tone ?? 'neutral'}`} style={{ flexGrow: s.value }} />
          ))}
        </div>
      )}
      {description && <div className="am-readout__d">{description}</div>}
    </div>
  );
}

/** Hairline-divided row of readouts: the summary strip at the top of a view. */
export function ReadoutStrip({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cx('am-readouts', className)} {...rest} />;
}
