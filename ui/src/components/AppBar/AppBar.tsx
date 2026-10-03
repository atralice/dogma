import * as stylex from '@stylexjs/stylex';
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { media } from '../../lib/media.stylex.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import { Kbd } from '../Kbd/Kbd.js';

type SpanProps = Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'> & StyleProps;

const pulse = stylex.keyframes({ '50%': { opacity: 0.35 } });

const s = stylex.create({
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: space.s4,
    height: 52,
    paddingInline: space.s6,
    overflowX: 'auto',
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: colors.canvas,
  },
  spacer: { flexGrow: 1 },
  wordmark: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.s2,
    flexShrink: 0,
    fontFamily: fonts.mono,
    fontSize: 14,
    fontWeight: 600,
    lineHeight: 1,
    letterSpacing: '-0.02em',
    color: colors.ink,
  },
  pin: {
    boxSizing: 'border-box',
    width: 12,
    height: 12,
    borderWidth: 1.5,
    borderStyle: 'solid',
    borderColor: colors.ink,
    borderRadius: radius.xs,
    backgroundImage: `radial-gradient(circle at 50% 50%, ${colors.accent} 0 2px, transparent 2.5px)`,
  },
  crumb: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.s2,
    flexShrink: 0,
    fontFamily: fonts.mono,
    fontSize: 12.5,
    color: colors.inkMuted,
    whiteSpace: 'nowrap',
  },
  repo: { color: colors.ink },
  sep: { color: colors.lineStrong },
  sync: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
    fontFamily: fonts.mono,
    fontSize: 11.5,
    color: colors.inkFaint,
    whiteSpace: 'nowrap',
  },
  syncError: { color: colors.crit },
  dot: { width: 6, height: 6, borderRadius: radius.full },
  synced: { backgroundColor: colors.accent, boxShadow: `0 0 0 3px ${colors.accentWash}` },
  syncing: {
    backgroundColor: colors.pending,
    boxShadow: `0 0 0 3px ${colors.pendingWash}`,
    animationName: { default: null, [media.motionOk]: pulse },
    animationDuration: '1.2s',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
  error: { backgroundColor: colors.crit, boxShadow: `0 0 0 3px ${colors.critWash}` },
  search: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    boxSizing: 'border-box',
    width: 260,
    minWidth: 150,
    height: 30,
    paddingLeft: 10,
    paddingRight: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: { default: colors.lineStrong, ':hover': colors.controlBorder },
    backgroundColor: colors.panel,
    fontFamily: fonts.sans,
    fontSize: 12.5,
    lineHeight: 1,
    color: colors.inkFaint,
    cursor: 'pointer',
    textAlign: 'left',
  },
  searchText: { flexGrow: 1 },
  // Inside the field's border the key-caps keep their fill, not a second border.
  searchKbd: { borderColor: 'transparent' },
});

/** Top bar: wordmark and crumb on the left, controls pushed right with `<AppBarSpacer />`. Scrolls sideways on narrow screens. */
export function AppBar({ xstyle, className, style, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & StyleProps) {
  return <header {...rest} {...sx([s.bar, xstyle], className, style)} />;
}

export function AppBarSpacer() {
  return <span {...stylex.props(s.spacer)} />;
}

/** `appmap` in mono with the square pin mark. There is no logo file yet. */
export function Wordmark({ xstyle, className, style, children = 'appmap', ...rest }: SpanProps) {
  return (
    <span {...rest} {...sx([s.wordmark, xstyle], className, style)}>
      <span aria-hidden {...stylex.props(s.pin)} />
      {children}
    </span>
  );
}

export interface RepoCrumbProps extends SpanProps {
  repo: string;
  /** A branch name, or a `BranchSwitcher` to change it. */
  branch?: ReactNode;
  /** Short head sha. */
  sha?: string;
}

/** `/ atralice/appmap @ main · 776235d` */
export function RepoCrumb({ repo, branch, sha, xstyle, className, style, ...rest }: RepoCrumbProps) {
  const sep = (c: string) => <span {...stylex.props(s.sep)}>{c}</span>;
  return (
    <span {...rest} {...sx([s.crumb, xstyle], className, style)}>
      {sep('/')}
      <b {...stylex.props(s.repo)}>{repo}</b>
      {branch && (
        <>
          {sep('@')}
          {branch}
        </>
      )}
      {sha && (
        <>
          {sep('·')}
          {sha}
        </>
      )}
    </span>
  );
}

export type SyncState = 'synced' | 'syncing' | 'error';

export interface SyncStatusProps extends SpanProps {
  /** `synced` steady accent dot · `syncing` pulses in `pending` · `error` in `crit`. */
  state?: SyncState;
  children: ReactNode;
}

export function SyncStatus({ state = 'synced', xstyle, className, style, children, ...rest }: SyncStatusProps) {
  return (
    <span role="status" data-state={state} {...rest} {...sx([s.sync, state === 'error' && s.syncError, xstyle], className, style)}>
      <span aria-hidden {...stylex.props(s.dot, s[state])} />
      {children}
    </span>
  );
}

export interface SearchTriggerProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style'>, StyleProps {
  placeholder?: string;
}

/** Opens the command palette. Wire ⌘K globally to the same handler. */
export function SearchTrigger({ placeholder = 'Jump to subject…', xstyle, className, style, ...rest }: SearchTriggerProps) {
  return (
    <button type="button" {...rest} {...sx([s.search, shared.focusRing, xstyle], className, style)}>
      <span {...stylex.props(s.searchText)}>{placeholder}</span>
      <Kbd xstyle={s.searchKbd}>⌘</Kbd>
      <Kbd xstyle={s.searchKbd}>K</Kbd>
    </button>
  );
}
