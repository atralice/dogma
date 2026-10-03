import * as stylex from '@stylexjs/stylex';
import { useRef, type ElementType, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, space } from '../../tokens/tokens.stylex.js';

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  /** Shown faint after the label. */
  count?: number;
}

export interface TabsProps<T extends string = string>
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'className' | 'style'>,
    StyleProps {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Drop the full-width baseline, e.g. inside a panel header. */
  bare?: boolean;
}

const s = stylex.create({
  list: {
    display: 'flex',
    gap: space.s4,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  bare: { borderBottomWidth: 0 },
  tab: {
    paddingBlock: 10,
    paddingInline: 0,
    marginBottom: -1,
    borderWidth: 0,
    borderBottomWidth: 1.5,
    borderStyle: 'solid',
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    cursor: 'pointer',
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: '20px',
    color: { default: colors.inkMuted, ':hover': colors.ink },
  },
  selected: { color: colors.ink, borderBottomColor: colors.accent },
  link: { display: 'inline-block', textDecoration: 'none' },
  count: { marginLeft: space.s1, fontFamily: fonts.mono, fontSize: 11.5, color: colors.inkFaint },
});

/**
 * Underline tabs for views inside a mode. Arrow keys, Home and End move between tabs
 * (roving tabindex). Pair each tab with a panel via `aria-controls` if you render one.
 */
export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  bare,
  xstyle,
  className,
  style,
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
    <div role="tablist" {...rest} {...sx([s.list, bare && s.bare, xstyle], className, style)}>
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
            {...stylex.props(s.tab, selected && s.selected, shared.focusRing)}
          >
            {item.label}
            {item.count !== undefined && <small {...stylex.props(s.count)}>{item.count}</small>}
          </button>
        );
      })}
    </div>
  );
}

export interface NavTabItem extends TabItem {
  href: string;
}

export interface NavTabsProps extends Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'>, StyleProps {
  items: readonly NavTabItem[];
  /** Id of the current page's tab. */
  current?: string;
  /** Link component, e.g. Next's `Link`. Defaults to `a`. */
  linkAs?: ElementType;
  bare?: boolean;
  'aria-label': string;
}

/** `Tabs` that navigate: a `nav` of links, the current one marked `aria-current="page"`. Tab moves between them. */
export function NavTabs({ items, current, linkAs: Link = 'a', bare, xstyle, className, style, ...rest }: NavTabsProps) {
  return (
    <nav {...rest} {...sx([s.list, bare && s.bare, xstyle], className, style)}>
      {items.map((item) => {
        const selected = item.id === current;
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={selected ? 'page' : undefined}
            {...stylex.props(s.tab, s.link, selected && s.selected, shared.focusRing)}
          >
            {item.label}
            {item.count !== undefined && <small {...stylex.props(s.count)}>{item.count}</small>}
          </Link>
        );
      })}
    </nav>
  );
}
