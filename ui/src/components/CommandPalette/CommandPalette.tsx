import * as stylex from '@stylexjs/stylex';
import { useId, useMemo, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, shadows, space } from '../../tokens/tokens.stylex.js';
import { Kbd } from '../Kbd/Kbd.js';

export interface CommandItem {
  id: string;
  /** Matched and highlighted against the query. */
  label: string;
  /** Mono glyph in the gutter: `◆` feature, `▭` zone, `$` command. */
  icon?: ReactNode;
  /** Faint context after the label, e.g. a `<SubjectId>` or `zone · .map/**`. */
  meta?: ReactNode;
  /** Right-aligned hint, e.g. `copy`. */
  hint?: ReactNode;
  /** Set the label in mono (CLI commands). */
  mono?: boolean;
  /** Extra text to match on that isn't displayed. */
  keywords?: string;
}

export interface CommandGroup {
  label: string;
  items: readonly CommandItem[];
}

export interface CommandPaletteProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onSelect' | 'className' | 'style'>, StyleProps {
  groups: readonly CommandGroup[];
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (item: CommandItem) => void;
  /** Escape. */
  onClose?: () => void;
  placeholder?: string;
  /** Filter items by the query (every term must match). Turn off when results come from a server. */
  filter?: boolean;
  emptyLabel?: ReactNode;
  /** Focus the input on mount — right when the palette opens in a dialog. */
  autoFocus?: boolean;
}

const s = stylex.create({
  root: {
    width: 560,
    maxWidth: '100%',
    overflow: 'hidden',
    borderRadius: radius.md,
    backgroundColor: colors.panel,
    boxShadow: shadows.overlay,
    color: colors.ink,
  },
  inputRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingInline: space.s4,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  prompt: { fontFamily: fonts.mono, color: colors.accent },
  input: {
    flexGrow: 1,
    minWidth: 0,
    borderWidth: 0,
    // No ring: the open palette is the focus context, and the accent caret marks the input.
    outlineStyle: 'none',
    backgroundColor: 'transparent',
    fontFamily: fonts.mono,
    fontSize: 14,
    lineHeight: '20px',
    color: colors.ink,
    caretColor: colors.accent,
    '::placeholder': { color: colors.inkFaint },
  },
  list: { maxHeight: 360, overflowY: 'auto' },
  group: { paddingTop: space.s2, paddingBottom: space.s1 },
  groupLabel: { display: 'block', paddingInline: space.s4, paddingBottom: space.s1 },
  item: {
    display: 'grid',
    gridTemplateColumns: '20px minmax(0, 1fr) auto',
    alignItems: 'center',
    gap: 10,
    height: 36,
    paddingInline: space.s4,
    fontSize: 13,
    cursor: 'pointer',
  },
  active: { backgroundColor: colors.accentWash },
  icon: { fontFamily: fonts.mono, fontSize: 12, textAlign: 'center', color: colors.inkFaint },
  iconActive: { color: colors.accent },
  label: { display: 'flex', alignItems: 'baseline', gap: space.s2, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap' },
  mono: { fontFamily: fonts.mono, fontSize: 12.5 },
  meta: { overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 12, color: colors.inkFaint },
  hint: { fontSize: 11.5, color: colors.inkFaint },
  mark: { backgroundColor: 'transparent', color: colors.accent },
  empty: { padding: space.s4, fontSize: 13, color: colors.inkMuted },
  foot: {
    display: 'flex',
    gap: space.s4,
    paddingBlock: space.s2,
    paddingInline: space.s4,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    fontSize: 11.5,
    color: colors.inkFaint,
  },
  esc: { marginLeft: 'auto', fontFamily: fonts.mono },
});

const terms = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

export function matches(item: CommandItem, query: string): boolean {
  const hay = `${item.label} ${item.keywords ?? ''}`.toLowerCase();
  return terms(query).every((t) => hay.includes(t));
}

/** Wraps every occurrence of each query term in `<mark>`. */
export function highlight(text: string, query: string): ReactNode {
  const ts = terms(query);
  if (ts.length === 0) return text;
  const escaped = ts.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = text.split(new RegExp(`(${escaped.join('|')})`, 'gi'));
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} {...stylex.props(s.mark)}>
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/**
 * ⌘K palette: jump to a subject or copy a CLI command. The one floating layer in the system.
 * ↑/↓ move, Enter selects, Escape closes. Commands are copied, never run from the web.
 */
export function CommandPalette({
  groups,
  query,
  onQueryChange,
  onSelect,
  onClose,
  placeholder = 'Jump to subject or command…',
  filter = true,
  emptyLabel = 'No matches',
  autoFocus = true,
  xstyle,
  className,
  style,
  ...rest
}: CommandPaletteProps) {
  const baseId = useId();
  const visible = useMemo(
    () =>
      groups
        .map((g) => ({ ...g, items: filter ? g.items.filter((it) => matches(it, query)) : g.items }))
        .filter((g) => g.items.length > 0),
    [groups, query, filter],
  );
  const flat = useMemo(() => visible.flatMap((g) => g.items), [visible]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = flat.find((it) => it.id === activeId) ?? flat[0];
  const optionId = (id: string) => `${baseId}-opt-${id}`;

  const move = (delta: number) => {
    if (flat.length === 0) return;
    const i = active ? flat.indexOf(active) : -1;
    setActiveId(flat[(i + delta + flat.length) % flat.length].id);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      move(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      move(-1);
    } else if (e.key === 'Enter' && active) {
      e.preventDefault();
      onSelect(active);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
    }
  };

  return (
    <div {...rest} {...sx([s.root, xstyle], className, style)}>
      <div {...stylex.props(s.inputRow)}>
        <span aria-hidden {...stylex.props(s.prompt)}>
          ›
        </span>
        <input
          role="combobox"
          aria-expanded
          aria-controls={`${baseId}-list`}
          aria-activedescendant={active ? optionId(active.id) : undefined}
          aria-autocomplete="list"
          aria-label={placeholder}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setActiveId(null);
          }}
          onKeyDown={onKeyDown}
          autoFocus={autoFocus}
          spellCheck={false}
          {...stylex.props(s.input)}
        />
      </div>
      <div id={`${baseId}-list`} role="listbox" {...stylex.props(s.list)}>
        {visible.length === 0 && <div {...stylex.props(s.empty)}>{emptyLabel}</div>}
        {visible.map((group, gi) => (
          <div key={group.label} role="group" aria-labelledby={`${baseId}-g${gi}`} {...stylex.props(s.group)}>
            <span id={`${baseId}-g${gi}`} {...stylex.props(text.label, s.groupLabel)}>
              {group.label}
            </span>
            {group.items.map((item) => {
              const isActive = item === active;
              return (
                <div
                  key={item.id}
                  id={optionId(item.id)}
                  role="option"
                  aria-selected={isActive}
                  onMouseMove={() => !isActive && setActiveId(item.id)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSelect(item)}
                  {...stylex.props(s.item, isActive && s.active)}
                >
                  <span aria-hidden {...stylex.props(s.icon, isActive && s.iconActive)}>
                    {item.icon}
                  </span>
                  <span {...stylex.props(s.label)}>
                    <span {...stylex.props(item.mono && s.mono)}>{highlight(item.label, query)}</span>
                    {item.meta && <span {...stylex.props(s.meta)}>{item.meta}</span>}
                  </span>
                  <span {...stylex.props(s.hint)}>{isActive ? <Kbd>↵</Kbd> : item.hint}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div aria-hidden {...stylex.props(s.foot)}>
        <span>
          <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
        </span>
        <span>
          <Kbd>↵</Kbd> open
        </span>
        <span {...stylex.props(s.esc)}>esc</span>
      </div>
    </div>
  );
}
