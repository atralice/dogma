import * as stylex from '@stylexjs/stylex';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import { Kbd } from '../Kbd/Kbd.js';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style'>, StyleProps {
  /** `primary` is the one action a region exists for — at most one per panel. */
  variant?: ButtonVariant;
  /** `sm` inside table rows and cards. */
  size?: ButtonSize;
  /** A key shown as a key-cap after the label, e.g. `P`. */
  shortcut?: string;
}

const s = stylex.create({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    boxSizing: 'border-box',
    height: 28,
    paddingInline: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    fontFamily: fonts.sans,
    fontSize: 12.5,
    fontWeight: 500,
    lineHeight: 1,
    whiteSpace: 'nowrap',
    cursor: { default: 'pointer', ':disabled': 'not-allowed' },
    opacity: { default: 1, ':disabled': 0.45 },
    transitionProperty: 'background-color, color, border-color, filter',
    transitionDuration: '120ms',
  },
  secondary: {
    borderColor: colors.controlBorder,
    backgroundColor: { default: 'transparent', ':hover:not(:disabled)': colors.raised },
    color: colors.ink,
  },
  primary: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
    color: colors.onAccent,
    filter: { default: null, ':hover:not(:disabled)': 'brightness(1.06)' },
  },
  ghost: {
    borderColor: 'transparent',
    backgroundColor: { default: 'transparent', ':hover:not(:disabled)': colors.raised },
    color: { default: colors.inkMuted, ':hover:not(:disabled)': colors.ink },
  },
  sm: { height: 24, paddingInline: space.s2, fontSize: 12 },
  kbdOnAccent: { backgroundColor: 'transparent', borderColor: colors.onAccent, color: colors.onAccent, opacity: 0.7 },
});

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', shortcut, xstyle, className, style, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      {...rest}
      {...sx([s.base, s[variant], size === 'sm' && s.sm, shared.focusRing, xstyle], className, style)}
    >
      {children}
      {shortcut && (
        <Kbd aria-hidden xstyle={variant === 'primary' && s.kbdOnAccent}>
          {shortcut}
        </Kbd>
      )}
    </button>
  );
});
