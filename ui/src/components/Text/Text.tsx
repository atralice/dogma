import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { text } from '../../lib/styles.js';
import { colors } from '../../tokens/tokens.stylex.js';

export type TextVariant = keyof typeof text;
export type TextTone = 'default' | 'muted' | 'faint' | 'accent' | 'crit';

export interface TextProps extends Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'>, StyleProps {
  /** One of the system's text styles. Defaults to `body`. */
  variant?: TextVariant;
  /** `muted` for descriptions, `faint` for meta (timestamps, units). `label` is always faint. */
  tone?: TextTone;
  as?: 'span' | 'p' | 'div' | 'h1' | 'h2' | 'h3' | 'strong';
}

const tones = stylex.create({
  default: { color: colors.ink },
  muted: { color: colors.inkMuted },
  faint: { color: colors.inkFaint },
  accent: { color: colors.accent },
  crit: { color: colors.crit },
});
const reset = stylex.create({ block: { margin: 0 } });

/** Text in one of the system's styles and tones. Headings and paragraphs lose their default margins. */
export function Text({ variant = 'body', tone, as: Tag = 'span', xstyle, className, style, ...rest }: TextProps) {
  return (
    <Tag
      {...rest}
      {...sx([reset.block, text[variant], tone && tones[tone], xstyle], className, style)}
    />
  );
}

/** Uppercase mono label for column heads, readout labels and section eyebrows. */
export function Label(props: Omit<TextProps, 'variant' | 'tone'>) {
  return <Text variant="label" {...props} />;
}
