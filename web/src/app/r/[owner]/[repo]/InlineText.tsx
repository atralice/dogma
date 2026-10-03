import { InlineCode } from '@appmap/ui';

/** Text with `backtick` spans shown as inline code, as map files write commands. */
export function InlineText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/).map((part, i) =>
        part.startsWith('`') && part.endsWith('`') && part.length > 2 ? <InlineCode key={i}>{part.slice(1, -1)}</InlineCode> : part
      )}
    </>
  );
}
