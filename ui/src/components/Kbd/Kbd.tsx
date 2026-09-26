import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';

/** A single key-cap: `⌘`, `K`, `↵`. Render one per key. */
export function Kbd({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <kbd className={cx('am-kbd', className)} {...rest} />;
}
