import * as stylex from '@stylexjs/stylex';
import type { CSSProperties } from 'react';
import { cx } from './cx.js';

/** Style overrides a consumer compiled with StyleX can pass to any component. */
export type XStyle = stylex.StyleXStyles;

/** Props every component accepts on its root for styling from outside. */
export interface StyleProps {
  /** StyleX overrides — the idiomatic way to adjust a component from StyleX code. */
  xstyle?: XStyle;
  /** Plain class name, for code that doesn't use StyleX. */
  className?: string;
  style?: CSSProperties;
}


/**
 * `stylex.props(...)` plus an outside `className`/`style`, merged so neither clobbers the other.
 * Pass the component's own styles first and the consumer's `xstyle` last so it wins.
 */
/** Anything `stylex.props` accepts: compiled styles, themes, falsy values, nested arrays. */
type StyleArg = stylex.StyleXArray<
  null | undefined | boolean | stylex.CompiledStyles | Readonly<[stylex.CompiledStyles, stylex.InlineStyles]>
>;

// The return type is written out, so the declarations name no package path (TS2742 under a pnpm layout).
export function sx(styles: ReadonlyArray<StyleArg>, className?: string, style?: CSSProperties): { className?: string; style?: CSSProperties } {
  const p = stylex.props(...styles);
  return {
    className: cx(p.className, className) || undefined,
    style: p.style || style ? { ...p.style, ...style } : undefined,
  };
}
