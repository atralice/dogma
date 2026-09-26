import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts } from '../../tokens/tokens.stylex.js';

export interface BusFactorProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** People able to own the subject: owners + backups. */
  count: number;
  /** Pips drawn; counts above show as `3+`. */
  max?: number;
  /** Paint in `crit` — use when count is 1 and the subject is critical. */
  risk?: boolean;
}

const s = stylex.create({
  root: { display: 'inline-flex', alignItems: 'center', gap: 3 },
  pip: { width: 6, height: 12, borderRadius: 1, backgroundColor: colors.lineStrong },
  filled: { backgroundColor: colors.inkMuted },
  filledRisk: { backgroundColor: colors.crit },
  count: { marginLeft: 6, fontStyle: 'normal', fontFamily: fonts.mono, fontSize: 12, color: colors.inkMuted },
  countRisk: { color: colors.crit },
});

/** Bus-factor meter: one pip per person who can own the subject. */
export function BusFactor({ count, max = 3, risk, xstyle, className, style, ...rest }: BusFactorProps) {
  const label = count > max ? `${max}+` : String(count);
  return (
    <span
      role="img"
      aria-label={`Bus factor ${label}`}
      data-risk={risk || undefined}
      {...rest}
      {...sx([s.root, xstyle], className, style)}
    >
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          data-filled={i < count || undefined}
          {...stylex.props(s.pip, i < count && (risk ? s.filledRisk : s.filled))}
        />
      ))}
      <em aria-hidden {...stylex.props(s.count, risk && s.countRisk)}>
        {label}
      </em>
    </span>
  );
}
