import { forwardRef, type HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';
import type { Theme } from '../../tokens/tokens.js';

export interface ThemeRootProps extends HTMLAttributes<HTMLDivElement> {
  /** Defaults to `dark`, the primary theme. */
  theme?: Theme;
}

/**
 * Scopes AppMap styles and a theme to a subtree. Wrap every app (or island) in one.
 * Nest a second root to flip the theme locally.
 */
export const ThemeRoot = forwardRef<HTMLDivElement, ThemeRootProps>(function ThemeRoot(
  { theme = 'dark', className, ...rest },
  ref,
) {
  return <div ref={ref} data-theme={theme} className={cx('am', className)} {...rest} />;
});
