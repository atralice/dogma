import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import type { CriticalityLevel } from '../../lib/schema.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts } from '../../tokens/tokens.stylex.js';

export interface CriticalityProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  level: CriticalityLevel;
  /** Glyph only, for map nodes. */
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
    color: colors.inkFaint,
    whiteSpace: 'nowrap',
  },
  critical: { color: colors.crit },
  glyph: { flexShrink: 0, width: 7, height: 7, backgroundColor: colors.controlBorder },
  triangle: {
    width: 10,
    height: 9,
    backgroundColor: colors.crit,
    clipPath: 'polygon(50% 0, 100% 100%, 0 100%)',
  },
  diamond: {
    boxSizing: 'border-box',
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.controlBorder,
    transform: 'rotate(45deg)',
  },
});

/** Criticality from `criticality.yaml`: critical ▲ (crit) · standard ■ · experimental ◇ dashed. */
export function Criticality({ level, hideLabel, xstyle, className, style, ...rest }: CriticalityProps) {
  return (
    <span
      data-level={level}
      title={hideLabel ? level : undefined}
      {...rest}
      {...sx([s.root, level === 'critical' && s.critical, xstyle], className, style)}
    >
      <span
        aria-hidden
        {...stylex.props(s.glyph, level === 'critical' && s.triangle, level === 'experimental' && s.diamond)}
      />
      {hideLabel ? <span {...stylex.props(shared.visuallyHidden)}>{level}</span> : level}
    </span>
  );
}
