import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';

/** Uppercase mono label for column heads, readout labels and section eyebrows. */
export function Label({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx('am-label', className)} {...rest} />;
}
