import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';

export interface OwnerProps extends HTMLAttributes<HTMLSpanElement> {
  /** GitHub login. `null`/omitted renders the missing-owner state. */
  login?: string | null;
  /** Text for the missing state. */
  missingLabel?: string;
}

/** `atralice` → `AT`, `maria-rossi` → `MR`. */
export function initials(login: string): string {
  const parts = login.split(/[-_.]/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : login.slice(0, 2);
  return letters.toUpperCase();
}

/** An owner as a GitHub login with a two-letter mark; a missing owner or backup is shown as a gap, in `crit`. */
export function Owner({ login, missingLabel = 'no backup', className, ...rest }: OwnerProps) {
  if (!login) {
    return (
      <span className={cx('am-owner', 'am-owner--none', className)} {...rest}>
        <i aria-hidden>?</i>
        {missingLabel}
      </span>
    );
  }
  return (
    <span className={cx('am-owner', className)} {...rest}>
      <i aria-hidden>{initials(login)}</i>
      {login}
    </span>
  );
}
