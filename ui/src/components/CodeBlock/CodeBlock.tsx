import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx.js';

export interface CodeBlockProps extends HTMLAttributes<HTMLPreElement> {
  /** Shell prompt shown in `accent` and excluded from selection. Pass `null` for plain code. */
  prompt?: string | null;
}

/** A CLI command or YAML excerpt. Commands are for copying — the web never runs them. */
export function CodeBlock({ prompt = '$', className, children, ...rest }: CodeBlockProps) {
  return (
    <pre className={cx('am-code', className)} {...rest}>
      {prompt && <span className="am-code__prompt" aria-hidden>{`${prompt} `}</span>}
      <code>{children}</code>
    </pre>
  );
}
