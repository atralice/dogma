import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes, ReactNode } from 'react';
import type { FeatureStatus, SurfaceStatus } from '../../lib/schema.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, radius } from '../../tokens/tokens.stylex.js';

export type Status = FeatureStatus | SurfaceStatus;

export interface StatusGlyphProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  status: Status;
  /** Glyph only (map nodes, legends). The status stays available to assistive tech. */
  hideLabel?: boolean;
  /** Overrides the visible label; defaults to the status itself. */
  children?: ReactNode;
}

const s = stylex.create({
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 12.5,
    lineHeight: '18px',
    color: colors.inkMuted,
    whiteSpace: 'nowrap',
  },
  deprecatedText: { textDecorationLine: 'line-through', textDecorationColor: colors.inkFaint },
  dot: {
    boxSizing: 'border-box',
    width: 9,
    height: 9,
    flexShrink: 0,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'solid',
    borderColor: colors.controlBorder,
  },
});

/** One shape per status: the shape alone tells them apart, colour confirms. */
const dots = stylex.create({
  candidate: { borderStyle: 'dashed' },
  planned: { borderStyle: 'dashed' },
  building: {
    borderColor: colors.pending,
    backgroundImage: `linear-gradient(90deg, ${colors.pending} 50%, transparent 50%)`,
  },
  shipped: { borderColor: colors.confirmed, backgroundColor: colors.confirmed },
  active: { borderColor: colors.accent, backgroundColor: colors.accent },
  deprecated: {
    borderColor: colors.inkFaint,
    backgroundImage: `linear-gradient(135deg, transparent 43%, ${colors.inkFaint} 43% 57%, transparent 57%)`,
  },
});

/**
 * Lifecycle status as shape + colour + word:
 * candidate/planned dashed ring · building half disc · shipped/active solid disc · deprecated slashed.
 */
export function StatusGlyph({ status, hideLabel, children, xstyle, className, style, ...rest }: StatusGlyphProps) {
  return (
    <span
      data-status={status}
      title={hideLabel ? status : undefined}
      {...rest}
      {...sx([s.root, status === 'deprecated' && !hideLabel && s.deprecatedText, xstyle], className, style)}
    >
      <span aria-hidden {...stylex.props(s.dot, dots[status])} />
      {hideLabel ? <span {...stylex.props(shared.visuallyHidden)}>{status}</span> : (children ?? status)}
    </span>
  );
}
