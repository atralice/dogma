import { useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../../lib/cx.js';

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  /** Shown faint after the label. */
  count?: number;
}

export interface TabsProps<T extends string = string>
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Drop the full-width baseline, e.g. inside a panel header. */
  bare?: boolean;
}

/**
 * Underline tabs for views inside a mode. Arrow keys, Home and End move between tabs
 * (roving tabindex). Pair each tab with a panel via `aria-controls` if you render one.
 */
export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  bare,
  className,
  ...rest
}: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = items.length - 1;
    const next =
      e.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : e.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    refs.current[next]?.focus();
    onChange(items[next].id);
  };

  return (
    <div role="tablist" className={cx('am-tabs', bare && 'am-tabs--bare', className)} {...rest}>
      {items.map((item, i) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {item.label}
            {item.count !== undefined && <small>{item.count}</small>}
          </button>
        );
      })}
    </div>
  );
}
