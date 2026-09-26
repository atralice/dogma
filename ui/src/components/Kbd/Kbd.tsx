import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

export type KbdProps = Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & StyleProps;

const s = stylex.create({
  kbd: {
    display: 'inline-grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    minWidth: 18,
    height: 18,
    paddingInline: space.s1,
    borderRadius: radius.xs,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.raised,
    fontFamily: fonts.mono,
    fontSize: 10.5,
    fontWeight: 500,
    lineHeight: 1,
    color: colors.inkMuted,
  },
});

/** A single key-cap: `⌘`, `K`, `↵`. Render one per key. */
export function Kbd({ xstyle, className, style, ...rest }: KbdProps) {
  return <kbd {...rest} {...sx([s.kbd, xstyle], className, style)} />;
}
