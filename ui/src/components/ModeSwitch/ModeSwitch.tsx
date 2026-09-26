import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';
import { MODES, type Mode } from '../../lib/schema.js';

export interface ModeSwitchProps<M extends string = Mode>
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  value: M;
  onChange: (mode: M) => void;
  /** Defaults to AppMap's three modes, always in this order: eng, product, dashboard. */
  modes?: readonly M[];
}

/** Segmented switch between AppMap's modes. */
export function ModeSwitch<M extends string = Mode>({
  value,
  onChange,
  modes = MODES as unknown as readonly M[],
  className,
  'aria-label': ariaLabel = 'Mode',
  ...rest
}: ModeSwitchProps<M>) {
  return (
    <div role="group" aria-label={ariaLabel} className={cx('am-modes', className)} {...rest}>
      {modes.map((mode) => (
        <button key={mode} type="button" aria-pressed={mode === value} onClick={() => onChange(mode)}>
          {mode}
        </button>
      ))}
    </div>
  );
}
