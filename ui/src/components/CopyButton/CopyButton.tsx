import { useEffect, useRef, useState } from 'react';
import { Button, type ButtonProps } from '../Button/Button.js';

export interface CopyButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  /** What goes on the clipboard. */
  text: string;
  label?: string;
  copiedLabel?: string;
  onCopy?: () => void;
}

/** A button that copies `text` and says so for 1.5s. The label change is announced to screen readers. */
export function CopyButton({ text, label = 'Copy', copiedLabel = 'Copied', onCopy, ...rest }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      {...rest}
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
      {copied ? copiedLabel : label}
    </Button>
  );
}
