import * as stylex from '@stylexjs/stylex';
import { type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, space } from '../../tokens/tokens.stylex.js';

export type PageWidth = 'narrow' | 'default' | 'wide';

const s = stylex.create({
  page: { boxSizing: 'border-box', width: '100%', marginInline: 'auto', paddingBlock: space.s8, paddingInline: space.s6 },
  narrow: { maxWidth: 900 },
  default: { maxWidth: 1200 },
  wide: { maxWidth: 1280 },
  header: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.s4, marginBottom: space.s6 },
  headText: { display: 'flex', flexDirection: 'column', gap: space.s2, minWidth: 0, flex: '1 1 420px' },
  title: { margin: 0, color: colors.ink },
  description: { margin: 0, maxWidth: 720, color: colors.inkMuted },
  actions: { display: 'flex', flexWrap: 'wrap', gap: space.s2, alignItems: 'center' },
  crumbs: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: space.s2, margin: 0, padding: 0, listStyle: 'none' },
  crumb: { display: 'inline-flex', alignItems: 'center', gap: space.s2 },
  crumbLink: {
    color: { default: colors.inkMuted, ':hover': colors.ink },
    textDecoration: 'none',
    borderRadius: 2,
  },
  current: { color: colors.ink },
  plain: { color: colors.inkMuted },
  sep: { color: colors.inkFaint },
});

export interface PageProps extends Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'>, StyleProps {
  /** `narrow` for single-column flows (onboarding), `wide` for canvases (the Map). */
  width?: PageWidth;
}

/** The page's `<main>`: centred, max-width, page side padding. */
export function Page({ width = 'default', xstyle, className, style, ...rest }: PageProps) {
  return <main {...rest} {...sx([s.page, s[width], xstyle], className, style)} />;
}

export interface PageHeaderProps extends Omit<HTMLAttributes<HTMLElement>, 'title' | 'className' | 'style'>, StyleProps {
  title: ReactNode;
  /** One or two sentences under the title, in muted text. */
  description?: ReactNode;
  /** A `Breadcrumb` above the title. */
  crumbs?: ReactNode;
  /** Buttons on the right; wraps under the title on narrow screens. */
  actions?: ReactNode;
}

/** Title, description and actions at the top of a page. The title is the page's one `h1`. */
export function PageHeader({ title, description, crumbs, actions, xstyle, className, style, ...rest }: PageHeaderProps) {
  return (
    <header {...rest} {...sx([s.header, xstyle], className, style)}>
      <div {...stylex.props(s.headText)}>
        {crumbs}
        <h1 {...stylex.props(text.title, s.title)}>{title}</h1>
        {description && <p {...stylex.props(text.body, s.description)}>{description}</p>}
      </div>
      {actions && <div {...stylex.props(s.actions)}>{actions}</div>}
    </header>
  );
}

export interface Crumb {
  label: ReactNode;
  /** Omit on the last crumb: it is the current page. */
  href?: string;
}

export interface BreadcrumbProps extends Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'>, StyleProps {
  items: readonly Crumb[];
  /** Link component, e.g. Next's `Link`. Defaults to `a`. */
  linkAs?: ElementType;
}

/** Where this page sits: `Overview › Map authoring › Map pack`. The last item is the current page. */
export function Breadcrumb({ items, linkAs: Link = 'a', xstyle, className, style, ...rest }: BreadcrumbProps) {
  return (
    <nav aria-label="Breadcrumb" {...rest} {...sx([xstyle], className, style)}>
      <ol {...stylex.props(text.small, s.crumbs)}>
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} {...stylex.props(s.crumb)}>
              {c.href && !last ? (
                <Link href={c.href} {...stylex.props(s.crumbLink, shared.focusRing)}>
                  {c.label}
                </Link>
              ) : (
                <span aria-current={last ? 'page' : undefined} {...stylex.props(last ? s.current : s.plain)}>
                  {c.label}
                </span>
              )}
              {!last && <span aria-hidden {...stylex.props(s.sep)}>›</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
