import { Fragment, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../../lib/cx.js';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** `end` right-aligns and sets numbers in tabular mono. */
  align?: 'start' | 'end';
  width?: number | string;
}

export interface DataTableProps<T> extends Omit<HTMLAttributes<HTMLTableElement>, 'children'> {
  columns: readonly Column<T>[];
  rows: readonly T[];
  getRowKey: (row: T) => string;
  /** Consecutive rows with the same group get a group header row, e.g. `surface:cli · active`. */
  getGroup?: (row: T) => string;
  selectedKey?: string | null;
  /** Critical × bus-factor-1 rows get the `crit` inset rule. */
  isRowAtRisk?: (row: T) => boolean;
  /** Makes rows clickable and keyboard-activatable (Enter / Space). */
  onRowClick?: (row: T) => void;
  /** Accessible name for the table. */
  caption?: string;
}

/** The dense, hairline table AppMap uses for features, zones and owners. */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  getGroup,
  selectedKey,
  isRowAtRisk,
  onRowClick,
  caption,
  className,
  ...rest
}: DataTableProps<T>) {
  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onRowClick?.(row);
    }
  };

  return (
    <table className={cx('am-table', onRowClick && 'am-table--interactive', className)} {...rest}>
      {caption && <caption className="am-visually-hidden">{caption}</caption>}
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key} scope="col" className={c.align === 'end' ? 'am-num' : undefined} style={{ width: c.width }}>
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => {
          const key = getRowKey(row);
          const group = getGroup?.(row);
          const newGroup = group !== undefined && (i === 0 || getGroup?.(rows[i - 1]) !== group);
          const selected = key === selectedKey;
          return (
            <Fragment key={key}>
              {newGroup && (
                <tr className="am-table__group">
                  <th scope="rowgroup" colSpan={columns.length}>
                    {group}
                  </th>
                </tr>
              )}
              <tr
                className={cx(selected && 'is-selected', isRowAtRisk?.(row) && 'is-risk')}
                aria-selected={onRowClick ? selected : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => onKeyDown(e, row) : undefined}
              >
                {columns.map((c) => (
                  <td key={c.key} className={c.align === 'end' ? 'am-num' : undefined}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

export interface CellTitleProps {
  title: ReactNode;
  /** Usually a `<SubjectId>`. */
  sub?: ReactNode;
}

/** Two-line cell: human title over its subject id. */
export function CellTitle({ title, sub }: CellTitleProps) {
  return (
    <span className="am-cell-title">
      <span>{title}</span>
      {sub}
    </span>
  );
}
