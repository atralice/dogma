import * as stylex from '@stylexjs/stylex';
import {
  Children,
  createContext,
  use,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, shadows, space } from '../../tokens/tokens.stylex.js';
import { Kbd } from '../Kbd/Kbd.js';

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

/** True when `text` contains every whitespace-separated term of `query`. Use it to pick which items to render. */
export function matches(text: string, query: string): boolean {
  const hay = text.toLowerCase();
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

/** What every palette part can read and do. `CommandPalette` is the only place that knows how it's stored. */
interface CommandPaletteContextValue {
  state: { query: string; activeValue: string | null; hasItems: boolean };
  actions: {
    setQuery: (query: string) => void;
    setActive: (value: string) => void;
    move: (delta: number) => void;
    select: (value: string) => void;
    selectActive: () => void;
    close: () => void;
  };
  meta: { listId: string; optionId: (value: string) => string };
}

const CommandPaletteContext = createContext<CommandPaletteContextValue | null>(null);

function usePalette(part: string) {
  const ctx = use(CommandPaletteContext);
  if (!ctx) throw new Error(`<${part}> must be inside <CommandPalette>`);
  return ctx;
}

export interface CommandPaletteProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onSelect' | 'className' | 'style'>, StyleProps {
  query: string;
  onQueryChange: (query: string) => void;
  /** Called with the chosen item's `value`, from a click or Enter. */
  onSelect: (value: string) => void;
  /** Escape. In a `BareModal`, close the modal. */
  onClose?: () => void;
  /** `CommandInput`, `CommandList` (with groups and items) and `CommandFooter`. */
  children: ReactNode;
}

/**
 * ⌘K palette: jump to a subject or copy a CLI command. The one floating layer in the system.
 * ↑/↓ move, Enter selects, Escape closes. Commands are copied, never run from the web.
 *
 * Compose it from parts and render only the items that match — `matches(text, query)` helps:
 * `<CommandPalette><CommandInput /><CommandList><CommandGroup label><CommandItem value>…`
 */
export function CommandPalette({ query, onQueryChange, onSelect, onClose, children, xstyle, className, style, ...rest }: CommandPaletteProps) {
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeValue, setActiveValue] = useState<string | null>(null);
  const [hasItems, setHasItems] = useState(true);

  const optionId = (value: string) => `${baseId}-opt-${value}`;
  const options = () => Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
  const valueOf = (el: HTMLElement) => el.dataset.value!;

  // Items are whatever the caller rendered; keep the active one valid (first item by default).
  useLayoutEffect(() => {
    const els = options();
    setHasItems(els.length > 0);
    if (els.length > 0 && !els.some((el) => valueOf(el) === activeValue)) setActiveValue(valueOf(els[0]));
  });

  const value: CommandPaletteContextValue = {
    state: { query, activeValue, hasItems },
    actions: {
      setQuery: (q) => {
        onQueryChange(q);
        setActiveValue(null);
      },
      setActive: setActiveValue,
      move: (delta) => {
        const values = options().map(valueOf);
        if (values.length === 0) return;
        const i = activeValue === null ? -1 : values.indexOf(activeValue);
        setActiveValue(values[(i + delta + values.length) % values.length]);
      },
      select: onSelect,
      selectActive: () => {
        if (activeValue !== null) onSelect(activeValue);
      },
      close: () => onClose?.(),
    },
    meta: { listId: `${baseId}-list`, optionId },
  };

  return (
    <CommandPaletteContext value={value}>
      <div ref={rootRef} {...rest} {...sx([s.root, xstyle], className, style)}>
        {children}
      </div>
    </CommandPaletteContext>
  );
}

export interface CommandInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'className' | 'style'> {
  placeholder?: string;
}

/** The query field. Pass `autoFocus` when the palette opens in a dialog. */
export function CommandInput({ placeholder = 'Jump to subject or command…', onKeyDown, ...rest }: CommandInputProps) {
  const { state, actions, meta } = usePalette('CommandInput');

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      actions.move(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      actions.move(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      actions.selectActive();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      actions.close();
    }
  };

  return (
    <div {...stylex.props(s.inputRow)}>
      <span aria-hidden {...stylex.props(s.prompt)}>
        ›
      </span>
      <input
        role="combobox"
        aria-expanded
        aria-controls={meta.listId}
        aria-activedescendant={state.hasItems && state.activeValue !== null ? meta.optionId(state.activeValue) : undefined}
        aria-autocomplete="list"
        aria-label={placeholder}
        placeholder={placeholder}
        spellCheck={false}
        {...rest}
        value={state.query}
        onChange={(e) => actions.setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        {...stylex.props(s.input)}
      />
    </div>
  );
}

/** The scrolling listbox holding `CommandGroup`s and `CommandEmpty`. */
export function CommandList({ children }: { children: ReactNode }) {
  const { meta } = usePalette('CommandList');
  return (
    <div id={meta.listId} role="listbox" {...stylex.props(s.list)}>
      {children}
    </div>
  );
}

/** Shown when no item is rendered. */
export function CommandEmpty({ children = 'No matches' }: { children?: ReactNode }) {
  const { state } = usePalette('CommandEmpty');
  return state.hasItems ? null : <div {...stylex.props(s.empty)}>{children}</div>;
}

/** A labelled group of items. Renders nothing when it has no items, so filter freely. */
export function CommandGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  if (Children.toArray(children).length === 0) return null;
  return (
    <div role="group" aria-labelledby={id} {...stylex.props(s.group)}>
      <span id={id} {...stylex.props(text.label, s.groupLabel)}>
        {label}
      </span>
      {children}
    </div>
  );
}

export interface CommandItemProps {
  /** Passed to `onSelect`; also the item's identity, e.g. `feature:map-pack`. */
  value: string;
  /** The label. Plain text gets the query highlighted. */
  children: ReactNode;
  /** Mono glyph in the gutter: `◆` feature, `▭` module. */
  icon?: ReactNode;
  /** Faint aside after the label, e.g. a `SubjectId`. */
  meta?: ReactNode;
  /** Right-aligned hint, replaced by ↵ while active. */
  hint?: ReactNode;
}

function Item({ value, children, icon, meta, hint, mono }: CommandItemProps & { mono?: boolean }) {
  const { state, actions, meta: ids } = usePalette('CommandItem');
  const isActive = state.activeValue === value;
  return (
    <div
      id={ids.optionId(value)}
      role="option"
      data-value={value}
      aria-selected={isActive}
      onMouseMove={() => !isActive && actions.setActive(value)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => actions.select(value)}
      {...stylex.props(s.item, isActive && s.active)}
    >
      <span aria-hidden {...stylex.props(s.icon, isActive && s.iconActive)}>
        {icon}
      </span>
      <span {...stylex.props(s.label)}>
        <span {...stylex.props(mono && s.mono)}>{typeof children === 'string' ? highlight(children, state.query) : children}</span>
        {meta && <span {...stylex.props(s.meta)}>{meta}</span>}
      </span>
      <span {...stylex.props(s.hint)}>{isActive ? <Kbd>↵</Kbd> : hint}</span>
    </div>
  );
}

/** A subject to jump to. */
export function CommandItem(props: CommandItemProps) {
  return <Item {...props} />;
}

/** A CLI command to copy: mono label, `$` in the gutter, `copy` hint. */
export function CommandCliItem({ icon = '$', hint = 'copy', ...props }: CommandItemProps) {
  return <Item icon={icon} hint={hint} {...props} mono />;
}

/** Key hints along the bottom edge. */
export function CommandFooter() {
  return (
    <div aria-hidden {...stylex.props(s.foot)}>
      <span>
        <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
      </span>
      <span>
        <Kbd>↵</Kbd> open
      </span>
      <span {...stylex.props(s.esc)}>esc</span>
    </div>
  );
}
