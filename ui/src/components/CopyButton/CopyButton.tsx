import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';
import { Button, type ButtonProps } from '../Button/Button.js';

export interface CopyButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  /** What goes on the clipboard. */
  text: string;
  label?: string;
  copiedLabel?: string;
  onCopy?: () => void;
}

const s = stylex.create({
  icon: { flexShrink: 0, width: 14, height: 14 },
  iconSm: { width: 12, height: 12 },
});

/** Two overlapping sheets; a check once copied. Stroke follows the button's text colour. */
function CopyIcon({ copied, small }: { copied: boolean; small: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" {...stylex.props(s.icon, small && s.iconSm)}>
      {copied ? (
        <path d="M3 8.5l3.25 3.25L13 5" />
      ) : (
        <>
          <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
          <path d="M10.5 3.5v-.5A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" />
        </>
      )}
    </svg>
  );
}

/** A button that copies `text` and says so for 1.5s. The label change is announced to screen readers. */
export function CopyButton({ text, label = 'Copy', copiedLabel = 'Copied', onCopy, size = 'md', ...rest }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      {...rest}
      size={size}
      aria-live="polite"
      data-copied={copied || undefined}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        onCopy?.();
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      }}
    >
      <CopyIcon copied={copied} small={size === 'sm'} />
      {copied ? copiedLabel : label}
    </Button>
  );
}
