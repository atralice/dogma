import { useId, useMemo, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../../lib/cx.js';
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

export interface CommandPaletteProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onSelect'> {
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
  return parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part));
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
  className,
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
    <div className={cx('am-cmd', className)} {...rest}>
      <div className="am-cmd__input">
        <span className="am-cmd__prompt" aria-hidden>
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
        />
      </div>
      <div id={`${baseId}-list`} role="listbox" className="am-cmd__list">
        {visible.length === 0 && <div className="am-cmd__empty">{emptyLabel}</div>}
        {visible.map((group, gi) => (
          <div key={group.label} role="group" aria-labelledby={`${baseId}-g${gi}`} className="am-cmd__group">
            <span id={`${baseId}-g${gi}`} className="am-label am-cmd__group-label">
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
                  className={cx('am-cmd__item', isActive && 'is-active')}
                  onMouseMove={() => !isActive && setActiveId(item.id)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSelect(item)}
                >
                  <span className="am-cmd__icon" aria-hidden>
                    {item.icon}
                  </span>
                  <span className="am-cmd__label">
                    <span className={item.mono ? 'am-mono' : undefined}>{highlight(item.label, query)}</span>
                    {item.meta && <span className="am-cmd__meta">{item.meta}</span>}
                  </span>
                  <span className="am-cmd__hint">{isActive ? <Kbd>↵</Kbd> : item.hint}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="am-cmd__foot" aria-hidden>
        <span>
          <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
        </span>
        <span>
          <Kbd>↵</Kbd> open
        </span>
        <span className="am-cmd__esc">esc</span>
      </div>
    </div>
  );
}
