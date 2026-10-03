import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts } from '../../tokens/tokens.stylex.js';

export interface CriticalMarkProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** Glyph only, for map nodes and row meta. The word stays available to assistive tech. */
  hideLabel?: boolean;
}

const s = stylex.create({
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: '16px',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: colors.crit,
    whiteSpace: 'nowrap',
  },
  triangle: {
    flexShrink: 0,
    width: 10,
    height: 9,
    backgroundColor: colors.crit,
    clipPath: 'polygon(50% 0, 100% 100%, 0 100%)',
  },
});

/**
 * A critical mark from `.map/control.yaml`: ▲ in `crit` plus the word "critical".
 * Criticality is a mark, not a level: render it only for marked subjects.
 */
export function CriticalMark({ hideLabel, xstyle, className, style, ...rest }: CriticalMarkProps) {
  return (
    <span data-critical title={hideLabel ? 'critical' : undefined} {...rest} {...sx([s.root, xstyle], className, style)}>
      <span aria-hidden {...stylex.props(s.triangle)} />
      {hideLabel ? <span {...stylex.props(shared.visuallyHidden)}>critical</span> : 'critical'}
    </span>
  );
}
