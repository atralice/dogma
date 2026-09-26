import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx.js';

export interface KeyValueItem {
  /** Schema field name as written in YAML: `surface`, `depends_on`. */
  term: string;
  value: ReactNode;
}

export interface KeyValueProps extends HTMLAttributes<HTMLDListElement> {
  items: readonly KeyValueItem[];
}

/** Inspector field list. Keep items in schema order. */
export function KeyValue({ items, className, ...rest }: KeyValueProps) {
  return (
    <dl className={cx('am-kv', className)} {...rest}>
      {items.map((item) => (
        <div key={item.term} className="am-kv__row">
          <dt>{item.term}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
