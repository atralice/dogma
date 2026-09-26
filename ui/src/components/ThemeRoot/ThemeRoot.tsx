import * as stylex from '@stylexjs/stylex';
import { forwardRef, type HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { themeStyles, type Theme } from '../../tokens/themes.js';
import { colors, fonts } from '../../tokens/tokens.stylex.js';

export interface ThemeRootProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'>, StyleProps {
  /** Defaults to `dark`, the primary theme. */
  theme?: Theme;
}

const s = stylex.create({
  root: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: '21px',
    color: colors.ink,
    backgroundColor: colors.canvas,
    WebkitFontSmoothing: 'antialiased',
    MozOsxFontSmoothing: 'grayscale',
  },
  dark: { colorScheme: 'dark' },
  light: { colorScheme: 'light' },
});

/**
 * Applies a theme and the base type to a subtree. Wrap every app (or island) in one;
 * nest another to flip a subtree — every themed token is re-set, so nesting is clean.
 */
export const ThemeRoot = forwardRef<HTMLDivElement, ThemeRootProps>(function ThemeRoot(
  { theme = 'dark', xstyle, className, style, ...rest },
  ref,
) {
  return (
    <div ref={ref} data-theme={theme} data-am-root="" {...rest} {...sx([themeStyles[theme], s.root, s[theme], xstyle], className, style)} />
  );
});
