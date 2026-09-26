import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx.js';

/** A surface on the page: `panel` fill, `line` hairline, `radius-md`. Never a shadow. */
export function Panel({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cx('am-panel', className)} {...rest} />;
}

export interface PanelHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode;
  /** Faint mono aside after the title: a count or scope (`critical × bus 1`). */
  meta?: ReactNode;
  /** Right-aligned: tabs, a tag, a small button. */
  actions?: ReactNode;
}

export function PanelHeader({ title, meta, actions, className, ...rest }: PanelHeaderProps) {
  return (
    <div className={cx('am-panel__head', className)} {...rest}>
      <h2 className="am-panel__title">{title}</h2>
      {meta && <span className="am-panel__meta">{meta}</span>}
      {actions && <div className="am-panel__actions">{actions}</div>}
    </div>
  );
}

export function PanelBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('am-panel__body', className)} {...rest} />;
}
