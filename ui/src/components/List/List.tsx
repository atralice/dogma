import * as stylex from '@stylexjs/stylex';
import {
  Children,
  cloneElement,
  isValidElement,
  type ElementType,
  type HTMLAttributes,
  type MouseEventHandler,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, radius, space } from '../../tokens/tokens.stylex.js';

const s = stylex.create({
  list: {
    margin: 0,
    padding: 0,
    listStyle: 'none',
    overflow: 'hidden',
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    borderRadius: radius.sm,
  },
  item: { margin: 0 },
  divided: { borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: space.s2,
    boxSizing: 'border-box',
    width: '100%',
    paddingBlock: 10,
    paddingInline: space.s3,
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: colors.ink,
    font: 'inherit',
    textAlign: 'left',
    textDecoration: 'none',
  },
  interactive: {
    cursor: 'pointer',
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    transitionProperty: 'background-color',
    transitionDuration: '120ms',
  },
  selected: {
    backgroundColor: { default: colors.accentWash, ':hover': colors.accentWash },
    boxShadow: `inset 2px 0 0 ${colors.accent}`,
  },
  main: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, flexGrow: 1 },
  title: { fontWeight: 500 },
  sub: { color: colors.inkMuted, fontSize: 12.5, lineHeight: '18px' },
  meta: { display: 'flex', alignItems: 'center', gap: space.s2, flexShrink: 0 },
});

export interface ListProps extends Omit<HTMLAttributes<HTMLUListElement>, 'className' | 'style'>, StyleProps {
  /** `ListItem`s. Each one after the first gets a hairline above it. */
  children: ReactNode;
}

/** Hairline-bordered list of rows: sidebars, pickers, "used by" lists. For columns of data use `DataTable`. */
export function List({ children, xstyle, className, style, ...rest }: ListProps) {
  let index = 0;
  return (
    <ul {...rest} {...sx([s.list, xstyle], className, style)}>
      {Children.map(children, (child) =>
        isValidElement(child) ? cloneElement(child as ReactElement<ListItemProps>, { divided: index++ > 0 }) : child,
      )}
    </ul>
  );
}

export interface ListItemProps extends Omit<HTMLAttributes<HTMLLIElement>, 'title' | 'onClick' | 'className' | 'style'>, StyleProps {
  title: ReactNode;
  /** Second line: usually a `<SubjectId>` or a short description. */
  sub?: ReactNode;
  /** Right-aligned: `Tag`, `StatusGlyph`, `Criticality`. */
  meta?: ReactNode;
  /** Renders the row as a link. */
  href?: string;
  /** Component the link renders with, e.g. Next's `Link` for client-side navigation. Defaults to `a`. */
  linkAs?: ElementType;
  /** Renders the row as a button (unless `href` is set, then it's the link's click handler). */
  onClick?: MouseEventHandler<HTMLElement>;
  selected?: boolean;
  /** Set by `List`. */
  divided?: boolean;
  /** The link or button element. */
  ref?: Ref<HTMLAnchorElement & HTMLButtonElement>;
}

/** One row of a `List`: a title, an optional second line and right-aligned meta. */
export function ListItem({
  title,
  sub,
  meta,
  href,
  linkAs: LinkTag = 'a',
  onClick,
  selected,
  divided,
  ref,
  xstyle,
  className,
  style,
  ...rest
}: ListItemProps) {
  const interactive = href !== undefined || onClick !== undefined;
  const rowStyles = stylex.props(s.row, interactive && s.interactive, interactive && shared.focusRingInset, selected && s.selected);
  const content = (
    <>
      <span {...stylex.props(s.main)}>
        <span {...stylex.props(s.title)}>{title}</span>
        {sub && <span {...stylex.props(s.sub)}>{sub}</span>}
      </span>
      {meta && <span {...stylex.props(s.meta)}>{meta}</span>}
    </>
  );

  return (
    <li data-selected={selected || undefined} {...rest} {...sx([s.item, divided && s.divided, xstyle], className, style)}>
      {href !== undefined ? (
        <LinkTag ref={ref} href={href} onClick={onClick} aria-current={selected ? 'page' : undefined} {...rowStyles}>
          {content}
        </LinkTag>
      ) : onClick ? (
        <button ref={ref} type="button" onClick={onClick} aria-pressed={selected ?? undefined} {...rowStyles}>
          {content}
        </button>
      ) : (
        <div {...rowStyles}>{content}</div>
      )}
    </li>
  );
}
