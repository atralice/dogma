import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';

export type TagTone = 'neutral' | 'accent' | 'pending' | 'confirmed' | 'crit';

export interface TagProps extends HTMLAttributes<HTMLSpanElement> {
  /** `neutral` is an outline for short ids (zones); the others are soft washes carrying meaning. */
  tone?: TagTone;
}

/** Small mono tag: zone ids, importance flags (`money`, `auth`), decision states. */
export function Tag({ tone = 'neutral', className, ...rest }: TagProps) {
  return <span className={cx('am-tag', tone !== 'neutral' && `am-tag--${tone}`, className)} {...rest} />;
}

/** Filled `crit` count or the literal CRIT, when a critical number must be seen from across the room. */
export function CritBadge({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx('am-crit-badge', className)} {...rest} />;
}
