import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes, ReactNode } from 'react';
import { text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

type DivProps = Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & StyleProps;

const s = stylex.create({
  panel: {
    overflow: 'hidden',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.panel,
  },
  head: {
    display: 'flex',
    alignItems: 'center',
    gap: space.s2,
    minHeight: 44,
    paddingInline: space.s4,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  title: { margin: 0 },
  meta: { fontFamily: fonts.mono, fontSize: 12.5, color: colors.inkFaint },
  actions: { display: 'flex', alignItems: 'center', gap: space.s2, marginLeft: 'auto' },
  body: { padding: space.s4 },
});

/** A surface on the page: `panel` fill, `line` hairline, `radius-md`. Never a shadow. */
export function Panel({ xstyle, className, style, ...rest }: DivProps) {
  return <section {...rest} {...sx([s.panel, xstyle], className, style)} />;
}

export interface PanelHeaderProps extends Omit<DivProps, 'title'> {
  title: ReactNode;
  /** Faint mono aside after the title: a count or scope (`critical × bus 1`). */
  meta?: ReactNode;
  /** Right-aligned: tabs, a tag, a small button. */
  actions?: ReactNode;
}

export function PanelHeader({ title, meta, actions, xstyle, className, style, ...rest }: PanelHeaderProps) {
  return (
    <div {...rest} {...sx([s.head, xstyle], className, style)}>
      <h2 {...stylex.props(text.heading, s.title)}>{title}</h2>
      {meta !== undefined && <span {...stylex.props(s.meta)}>{meta}</span>}
      {actions && <div {...stylex.props(s.actions)}>{actions}</div>}
    </div>
  );
}

export function PanelBody({ xstyle, className, style, ...rest }: DivProps) {
  return <div {...rest} {...sx([s.body, xstyle], className, style)} />;
}
