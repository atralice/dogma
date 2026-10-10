import * as stylex from '@stylexjs/stylex';
import { Fragment, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, space } from '../../tokens/tokens.stylex.js';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** `end` right-aligns and sets numbers in tabular mono. */
  align?: 'start' | 'end';
  width?: number | string;
}

export interface DataTableProps<T> extends Omit<HTMLAttributes<HTMLTableElement>, 'children' | 'className' | 'style'>, StyleProps {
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

const s = stylex.create({
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: {
    paddingBlock: 10,
    paddingInline: space.s3,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.lineStrong,
    textAlign: 'left',
    whiteSpace: 'nowrap',
    fontFamily: fonts.mono,
    fontSize: 10.5,
    lineHeight: '14px',
    fontWeight: 500,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: colors.inkFaint,
  },
  row: {
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    transitionProperty: 'background-color',
    transitionDuration: '120ms',
  },
  interactive: { cursor: 'pointer' },
  selected: { backgroundColor: { default: colors.accentWash, ':hover': colors.accentWash } },
  td: {
    height: 44,
    paddingInline: space.s3,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    verticalAlign: 'middle',
  },
  /** Outer cells line up with the panel's `space-4` padding. */
  firstCell: { paddingLeft: space.s4 },
  lastCell: { paddingRight: space.s4 },
  lastRow: { borderBottomWidth: 0 },
  num: { textAlign: 'right', fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' },
  ruleSelected: { boxShadow: `inset 2px 0 0 ${colors.accent}` },
  ruleRisk: { boxShadow: `inset 2px 0 0 ${colors.crit}` },
  group: {
    height: 30,
    paddingInline: space.s4,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.canvas,
    textAlign: 'left',
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: 400,
    letterSpacing: '0.04em',
    color: colors.inkFaint,
  },
  width: (width: number | string) => ({ width }),
  cellTitle: { display: 'flex', flexDirection: 'column', paddingBlock: 7 },
  cellTitleMain: { fontWeight: 500 },
});

/** The dense, hairline table AppMap uses for features, modules and owners. */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  getGroup,
  selectedKey,
  isRowAtRisk,
  onRowClick,
  caption,
  xstyle,
  className,
  style,
  ...rest
}: DataTableProps<T>) {
  const onKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onRowClick?.(row);
    }
  };

  return (
    <table {...rest} {...sx([s.table, xstyle], className, style)}>
      {caption && <caption {...stylex.props(shared.visuallyHidden)}>{caption}</caption>}
      <thead>
        <tr>
          {columns.map((c, ci) => (
            <th
              key={c.key}
              scope="col"
              {...stylex.props(
                s.th,
                ci === 0 && s.firstCell,
                ci === columns.length - 1 && s.lastCell,
                c.align === 'end' && s.num,
                c.width !== undefined && s.width(c.width),
              )}
            >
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
          const risk = isRowAtRisk?.(row) ?? false;
          const last = i === rows.length - 1;
          return (
            <Fragment key={key}>
              {newGroup && (
                <tr>
                  <th scope="rowgroup" colSpan={columns.length} {...stylex.props(s.group)}>
                    {group}
                  </th>
                </tr>
              )}
              <tr
                data-selected={selected || undefined}
                data-risk={risk || undefined}
                aria-selected={onRowClick ? selected : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => onKeyDown(e, row) : undefined}
                {...stylex.props(s.row, onRowClick && s.interactive, onRowClick && shared.focusRingInset, selected && s.selected)}
              >
                {columns.map((c, ci) => (
                  <td
                    key={c.key}
                    {...stylex.props(
                      s.td,
                      ci === 0 && s.firstCell,
                      ci === columns.length - 1 && s.lastCell,
                      last && s.lastRow,
                      c.align === 'end' && s.num,
                      ci === 0 && selected && s.ruleSelected,
                      ci === 0 && risk && s.ruleRisk,
                    )}
                  >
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
    <span {...stylex.props(s.cellTitle)}>
      <span {...stylex.props(s.cellTitleMain)}>{title}</span>
      {sub}
    </span>
  );
}
