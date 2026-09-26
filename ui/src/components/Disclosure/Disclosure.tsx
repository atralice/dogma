import * as stylex from '@stylexjs/stylex';
import { useState, type DetailsHTMLAttributes, type ReactNode } from 'react';
import { media } from '../../lib/media.stylex.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

export interface DisclosureProps
  extends Omit<DetailsHTMLAttributes<HTMLDetailsElement>, 'open' | 'className' | 'style'>,
    StyleProps {
  summary: ReactNode;
  defaultOpen?: boolean;
}

const s = stylex.create({
  summary: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    height: 24,
    paddingInline: space.s2,
    borderRadius: radius.sm,
    listStyle: 'none',
    cursor: 'pointer',
    userSelect: 'none',
    fontFamily: fonts.sans,
    fontSize: 12.5,
    fontWeight: 500,
    color: { default: colors.inkMuted, ':hover': colors.ink },
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    '::-webkit-details-marker': { display: 'none' },
  },
  chevron: {
    display: 'inline-block',
    fontSize: 9,
    transitionProperty: 'transform',
    transitionDuration: { default: null, [media.motionOk]: '120ms' },
  },
  chevronOpen: { transform: 'rotate(90deg)' },
  body: { marginTop: space.s3 },
});

/** Native `<details>` with the system's summary row: optional detail a user expands on demand. */
export function Disclosure({ summary, defaultOpen = false, onToggle, children, xstyle, className, style, ...rest }: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      open={open}
      data-open={open || undefined}
      onToggle={(e) => {
        setOpen(e.currentTarget.open);
        onToggle?.(e);
      }}
      {...rest}
      {...sx([xstyle], className, style)}
    >
      <summary {...stylex.props(s.summary, shared.focusRing)}>
        <span aria-hidden {...stylex.props(s.chevron, open && s.chevronOpen)}>
          ▶
        </span>
        {summary}
      </summary>
      <div {...stylex.props(s.body)}>{children}</div>
    </details>
  );
}
