import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';
import { Kbd } from '../Kbd/Kbd.js';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `primary` is the one action a region exists for — at most one per panel. */
  variant?: ButtonVariant;
  /** `sm` inside table rows and cards. */
  size?: ButtonSize;
  /** A key shown as a key-cap after the label, e.g. `P`. */
  shortcut?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', shortcut, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx('am-btn', `am-btn--${variant}`, size === 'sm' && 'am-btn--sm', className)}
      {...rest}
    >
      {children}
      {shortcut && <Kbd aria-hidden>{shortcut}</Kbd>}
    </button>
  );
});
