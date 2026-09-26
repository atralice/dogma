import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx.js';
import type { FeatureStatus, SurfaceStatus } from '../../lib/schema.js';

export interface StatusGlyphProps extends HTMLAttributes<HTMLSpanElement> {
  status: FeatureStatus | SurfaceStatus;
  /** Glyph only (map nodes, legends). The status stays available to assistive tech. */
  hideLabel?: boolean;
  /** Overrides the visible label; defaults to the status itself. */
  children?: ReactNode;
}

/**
 * Lifecycle status as shape + colour + word. The shape alone tells states apart:
 * candidate/planned dashed ring · building half disc · shipped/active solid disc · deprecated slashed.
 */
export function StatusGlyph({ status, hideLabel, children, className, ...rest }: StatusGlyphProps) {
  return (
    <span
      className={cx('am-st', `am-st--${status}`, hideLabel && 'am-st--bare', className)}
      title={hideLabel ? status : undefined}
      {...rest}
    >
      {hideLabel ? <span className="am-visually-hidden">{status}</span> : (children ?? status)}
    </span>
  );
}
