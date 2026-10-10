import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius } from '../../tokens/tokens.stylex.js';

export type TagTone = 'neutral' | 'accent' | 'pending' | 'confirmed' | 'crit';

export interface TagProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** `neutral` is an outline for short ids (modules); the others are soft washes carrying meaning. */
  tone?: TagTone;
}

const s = stylex.create({
  tag: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    boxSizing: 'border-box',
    height: 20,
    paddingInline: 6,
    borderRadius: radius.xs,
    borderWidth: 1,
    borderStyle: 'solid',
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: '18px',
    whiteSpace: 'nowrap',
  },
  badge: {
    display: 'inline-block',
    paddingInline: 5,
    borderRadius: radius.xs,
    backgroundColor: colors.crit,
    color: colors.onCrit,
    fontFamily: fonts.mono,
    fontSize: 10,
    lineHeight: '16px',
    fontWeight: 500,
    letterSpacing: '0.06em',
  },
});

const tones = stylex.create({
  neutral: { borderColor: colors.lineStrong, color: colors.inkMuted },
  accent: { borderColor: 'transparent', backgroundColor: colors.accentWash, color: colors.accent },
  pending: { borderColor: 'transparent', backgroundColor: colors.pendingWash, color: colors.pending },
  confirmed: { borderColor: 'transparent', backgroundColor: colors.confirmedWash, color: colors.confirmed },
  crit: { borderColor: 'transparent', backgroundColor: colors.critWash, color: colors.crit },
});

/** Small mono tag: module ids, importance flags (`money`, `auth`), decision states. */
export function Tag({ tone = 'neutral', xstyle, className, style, ...rest }: TagProps) {
  return <span data-tone={tone} {...rest} {...sx([s.tag, tones[tone], xstyle], className, style)} />;
}

/** Filled `crit` count or the literal CRIT, when a critical number must be seen from across the room. */
export function CritBadge({ xstyle, className, style, ...rest }: Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'> & StyleProps) {
  return <span {...rest} {...sx([s.badge, xstyle], className, style)} />;
}
