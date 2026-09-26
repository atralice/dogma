import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx.js';
import { Kbd } from '../Kbd/Kbd.js';

/** Top bar: wordmark and crumb on the left, controls pushed right with `<AppBarSpacer />`. */
export function AppBar({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <header className={cx('am-bar', className)} {...rest} />;
}

export function AppBarSpacer() {
  return <span className="am-bar__spacer" />;
}

/** `appmap` in mono with the square pin mark. There is no logo file yet. */
export function Wordmark({ className, children = 'appmap', ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cx('am-wordmark', className)} {...rest}>
      {children}
    </span>
  );
}

export interface RepoCrumbProps extends HTMLAttributes<HTMLSpanElement> {
  repo: string;
  branch?: string;
  /** Short head sha. */
  sha?: string;
}

/** `/ atralice/appmap @ main · 776235d` */
export function RepoCrumb({ repo, branch, sha, className, ...rest }: RepoCrumbProps) {
  return (
    <span className={cx('am-crumb', className)} {...rest}>
      <span className="am-crumb__sep">/</span>
      <b>{repo}</b>
      {branch && (
        <>
          <span className="am-crumb__sep">@</span>
          {branch}
        </>
      )}
      {sha && (
        <>
          <span className="am-crumb__sep">·</span>
          {sha}
        </>
      )}
    </span>
  );
}

export interface SyncStatusProps extends HTMLAttributes<HTMLSpanElement> {
  /** `synced` shows the steady accent dot; `syncing` pulses in `pending`; `error` is `crit`. */
  state?: 'synced' | 'syncing' | 'error';
  children: ReactNode;
}

export function SyncStatus({ state = 'synced', className, ...rest }: SyncStatusProps) {
  return <span role="status" className={cx('am-sync', `am-sync--${state}`, className)} {...rest} />;
}

export interface SearchTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  placeholder?: string;
}

/** Opens the command palette. Wire ⌘K globally to the same handler. */
export function SearchTrigger({ placeholder = 'Jump to subject…', className, ...rest }: SearchTriggerProps) {
  return (
    <button type="button" className={cx('am-search', className)} {...rest}>
      <span>{placeholder}</span>
      <Kbd>⌘</Kbd>
      <Kbd>K</Kbd>
    </button>
  );
}
