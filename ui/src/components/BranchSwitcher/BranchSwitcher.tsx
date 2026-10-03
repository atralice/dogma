import * as stylex from '@stylexjs/stylex';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import { CommandEmpty, CommandInput, CommandItem, CommandList, CommandPalette, matches } from '../CommandPalette/CommandPalette.js';

const s = stylex.create({
  trigger: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.s1,
    maxWidth: 320,
    paddingBlock: 2,
    paddingInline: 6,
    marginInline: -6,
    borderWidth: 0,
    borderRadius: radius.sm,
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    fontFamily: fonts.mono,
    fontSize: 12.5,
    color: colors.ink,
    cursor: 'pointer',
  },
  open: { backgroundColor: colors.raised },
  name: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  caret: { fontSize: 10, color: colors.inkFaint },
  // Fixed, so a bar that scrolls sideways does not clip it.
  layer: { position: 'fixed', zIndex: 50 },
  at: (top: number, left: number) => ({ top, left }),
  palette: { width: 380 },
});

export interface BranchOption {
  name: string;
  /** Right-aligned, e.g. `production` or `#50`. */
  hint?: ReactNode;
}

export interface BranchSwitcherProps extends StyleProps {
  current: string;
  /** In the order to show them; the caller puts the default branch and branches with a pull request first. */
  branches: readonly BranchOption[];
  onSelect: (name: string) => void;
  /** Accessible name of the trigger. */
  label?: string;
}

/**
 * The branch in a `RepoCrumb`: `main ▾` opens a search over the branches. Type to filter, ↑/↓ move, Enter picks,
 * Escape or a click outside closes. The current branch has a dot.
 */
export function BranchSwitcher({ current, branches, onSelect, label = 'Branch', xstyle, className, style }: BranchSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const dialogId = useId();

  const close = (refocus = true) => {
    setOpen(false);
    setQuery('');
    if (refocus) triggerRef.current?.focus();
  };

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left - 8, window.innerWidth - 388)) });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!layerRef.current?.contains(t) && !triggerRef.current?.contains(t)) close(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const shown = branches.filter((b) => matches(b.name, query));

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${label}: ${current}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        data-open={open || undefined}
        onClick={() => (open ? close() : setOpen(true))}
        {...sx([s.trigger, open && s.open, shared.focusRing, xstyle], className, style)}
      >
        <span {...stylex.props(s.name)}>{current}</span>
        <span aria-hidden {...stylex.props(s.caret)}>
          ▾
        </span>
      </button>
      {open && (
        <div ref={layerRef} id={dialogId} role="dialog" aria-label={`Switch ${label.toLowerCase()}`} {...stylex.props(s.layer, s.at(pos.top, pos.left))}>
          <CommandPalette
            query={query}
            onQueryChange={setQuery}
            onSelect={(name) => {
              close();
              if (name !== current) onSelect(name);
            }}
            onClose={close}
            xstyle={s.palette}
          >
            <CommandInput placeholder="Search branches…" autoFocus />
            <CommandList>
              <CommandEmpty>No branch matches</CommandEmpty>
              {shown.map((b) => (
                <CommandItem key={b.name} value={b.name} icon={b.name === current ? '●' : undefined} hint={b.hint}>
                  {b.name}
                </CommandItem>
              ))}
            </CommandList>
          </CommandPalette>
        </div>
      )}
    </>
  );
}
