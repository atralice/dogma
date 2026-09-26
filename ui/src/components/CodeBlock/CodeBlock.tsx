import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

export interface CodeBlockProps extends Omit<HTMLAttributes<HTMLPreElement>, 'className' | 'style'>, StyleProps {
  /** Shell prompt shown in `accent` and excluded from selection. Pass `null` for plain code. */
  prompt?: string | null;
}

const s = stylex.create({
  pre: {
    margin: 0,
    paddingBlock: 10,
    paddingInline: space.s3,
    overflow: 'auto',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    backgroundColor: colors.canvas,
    color: colors.ink,
  },
  code: { font: 'inherit' },
  prompt: { color: colors.accent, userSelect: 'none' },
  inline: {
    paddingBlock: 1,
    paddingInline: space.s1,
    borderRadius: radius.xs,
    backgroundColor: colors.raised,
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: '0.9em',
  },
});

/** A CLI command or YAML excerpt. Commands are for copying — the web never runs them. */
export function CodeBlock({ prompt = '$', xstyle, className, style, children, ...rest }: CodeBlockProps) {
  return (
    <pre {...rest} {...sx([text.code, s.pre, xstyle], className, style)}>
      {prompt && (
        <span aria-hidden {...stylex.props(s.prompt)}>
          {`${prompt} `}
        </span>
      )}
      <code {...stylex.props(s.code)}>{children}</code>
    </pre>
  );
}

/** A path, file name or short token inside running text: `.map/`, `cli/**`. */
export function InlineCode({ xstyle, className, style, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & StyleProps) {
  return <code {...rest} {...sx([s.inline, xstyle], className, style)} />;
}
