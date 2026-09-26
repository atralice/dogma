import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius } from '../../tokens/tokens.stylex.js';

export interface OwnerProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** GitHub login. `null`/omitted renders the missing-owner state. */
  login?: string | null;
  /** Text for the missing state. */
  missingLabel?: string;
}

const s = stylex.create({
  root: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: fonts.mono,
    fontSize: 12.5,
    lineHeight: '18px',
    color: colors.ink,
    whiteSpace: 'nowrap',
  },
  missing: { color: colors.crit },
  mark: {
    display: 'inline-grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    width: 18,
    height: 18,
    flexShrink: 0,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.raised,
    fontSize: 9.5,
    fontWeight: 500,
    letterSpacing: 0,
    color: colors.inkMuted,
  },
  markMissing: { borderStyle: 'dashed', borderColor: colors.crit, backgroundColor: 'transparent', color: colors.crit },
});

/** `atralice` → `AT`, `maria-rossi` → `MR`. */
export function initials(login: string): string {
  const parts = login.split(/[-_.]/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : login.slice(0, 2);
  return letters.toUpperCase();
}

/** An owner as a GitHub login with a two-letter mark; a missing owner or backup is shown as a gap, in `crit`. */
export function Owner({ login, missingLabel = 'no backup', xstyle, className, style, ...rest }: OwnerProps) {
  const missing = !login;
  return (
    <span data-missing={missing || undefined} {...rest} {...sx([s.root, missing && s.missing, xstyle], className, style)}>
      <span aria-hidden {...stylex.props(s.mark, missing && s.markMissing)}>
        {login ? initials(login) : '?'}
      </span>
      {login || missingLabel}
    </span>
  );
}
