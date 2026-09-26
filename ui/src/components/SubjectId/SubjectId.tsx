import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';
import { parseSubject } from '../../lib/schema.js';

export interface SubjectIdProps extends HTMLAttributes<HTMLElement> {
  /** A full subject reference: `feature:map-pack`, `zone:cli`, `workspace`. */
  subject: string;
  /** Renders a link; hover turns `accent`. */
  href?: string;
}

/**
 * The `kind:id` reference AppMap uses to name anything. Always show the full subject so it
 * can be pasted into `map pack`; put a human title above it, never instead of it.
 */
export function SubjectId({ subject, href, className, ...rest }: SubjectIdProps) {
  const { kind, id } = parseSubject(subject);
  const content = (
    <>
      {kind && <b>{kind}:</b>}
      {id}
    </>
  );
  const cls = cx('am-sid', className);
  return href ? (
    <a href={href} className={cls} {...rest}>
      {content}
    </a>
  ) : (
    <span className={cls} {...rest}>
      {content}
    </span>
  );
}
