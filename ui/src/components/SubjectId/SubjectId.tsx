import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { parseSubject } from '../../lib/schema.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts } from '../../tokens/tokens.stylex.js';

export interface SubjectIdProps extends Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'>, StyleProps {
  /** A full subject reference: `feature:map-pack`, `zone:cli`, `workspace`. */
  subject: string;
  /** Renders a link; hover turns `accent`. */
  href?: string;
}

const s = stylex.create({
  id: {
    fontFamily: fonts.mono,
    fontSize: 12.5,
    lineHeight: '18px',
    whiteSpace: 'nowrap',
    color: colors.ink,
    textDecoration: 'none',
  },
  link: { color: { default: colors.ink, ':hover': colors.accent } },
  kind: { color: colors.inkFaint },
});

/**
 * The `kind:id` reference AppMap uses to name anything. Always show the full subject so it
 * can be pasted into `map pack`; put a human title above it, never instead of it.
 */
export function SubjectId({ subject, href, xstyle, className, style, ...rest }: SubjectIdProps) {
  const { kind, id } = parseSubject(subject);
  const content = (
    <>
      {kind && <span {...stylex.props(s.kind)}>{kind}:</span>}
      {id}
    </>
  );
  return href ? (
    <a href={href} {...rest} {...sx([s.id, s.link, shared.focusRing, xstyle], className, style)}>
      {content}
    </a>
  ) : (
    <span {...rest} {...sx([s.id, xstyle], className, style)}>
      {content}
    </span>
  );
}
