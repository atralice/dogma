import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes, ReactNode } from 'react';
import { text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, radius, space } from '../../tokens/tokens.stylex.js';

export type CalloutTone = 'accent' | 'pending' | 'crit';

export interface CalloutProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'className' | 'style'>, StyleProps {
  /** `pending` for warnings and next steps, `crit` for errors, `accent` for neutral notes. */
  tone?: CalloutTone;
  title?: ReactNode;
}

const s = stylex.create({
  root: {
    paddingBlock: space.s3,
    paddingInline: space.s4,
    borderRadius: radius.sm,
    borderLeftWidth: 3,
    borderLeftStyle: 'solid',
    color: colors.ink,
  },
  title: { margin: 0, marginBottom: space.s1 },
  body: { margin: 0 },
});

const tones = stylex.create({
  accent: { borderLeftColor: colors.accent, backgroundColor: colors.accentWash },
  pending: { borderLeftColor: colors.pending, backgroundColor: colors.pendingWash },
  crit: { borderLeftColor: colors.crit, backgroundColor: colors.critWash },
});

const titleTones = stylex.create({
  accent: { color: colors.accent },
  pending: { color: colors.pending },
  crit: { color: colors.crit },
});

/**
 * A block of text set apart by a tone rule and wash: validation warnings, configuration
 * errors, "what happens next". The title carries the meaning in words, not only colour.
 */
export function Callout({ tone = 'accent', title, children, xstyle, className, style, ...rest }: CalloutProps) {
  return (
    <div data-tone={tone} {...rest} {...sx([s.root, tones[tone], xstyle], className, style)}>
      {title && <p {...stylex.props(text.heading, s.title, titleTones[tone])}>{title}</p>}
      <div {...stylex.props(text.body, s.body)}>{children}</div>
    </div>
  );
}
