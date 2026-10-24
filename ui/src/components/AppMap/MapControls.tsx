import * as stylex from '@stylexjs/stylex';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, shadows, space } from '../../tokens/tokens.stylex.js';

// The controls float on the map and stay small (sheet 6). A toolbar with many controls was decided against: the view
// selector, the layers, the doors and the zoom steps are four small buttons, and each opens on click.

const s = stylex.create({
  bar: { display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: space.s2 },
  kbd: { color: colors.inkFaint, fontFamily: fonts.mono, fontSize: 11 },
  wrap: { position: 'relative' },
  trigger: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.s2,
    height: 30,
    boxSizing: 'border-box',
    paddingInline: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel,
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: '18px',
    fontWeight: 500,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  chevron: { display: 'block', flexShrink: 0, color: colors.inkMuted },
  count: {
    minWidth: 18,
    height: 18,
    boxSizing: 'border-box',
    paddingInline: 5,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    color: colors.onAccent,
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: '18px',
    fontWeight: 600,
    textAlign: 'center',
  },
  panel: {
    position: 'absolute',
    top: 36,
    left: 0,
    zIndex: 20,
    minWidth: 240,
    maxHeight: 'min(560px, calc(100vh - 140px))',
    overflowY: 'auto',
    boxSizing: 'border-box',
    paddingBlock: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    backgroundColor: colors.panel,
    boxShadow: shadows.overlay,
  },
  heading: { display: 'block', paddingInline: space.s3, paddingTop: 6, paddingBottom: 4 },
  divider: { height: 1, marginBlock: 6, backgroundColor: colors.line },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: space.s2,
    width: '100%',
    boxSizing: 'border-box',
    paddingBlock: 6,
    paddingInline: space.s3,
    borderWidth: 0,
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 13.5,
    lineHeight: '19px',
    textAlign: 'left',
    cursor: 'pointer',
  },
  itemChecked: { backgroundColor: colors.raised },
  check: { width: 14, flexShrink: 0, color: colors.accent, fontSize: 12 },
  meta: { marginLeft: 'auto', paddingLeft: space.s3, fontFamily: fonts.mono, fontSize: 11, color: colors.inkFaint },
  layer: { display: 'flex', alignItems: 'center', gap: space.s3, paddingBlock: 7, paddingInline: space.s3 },
  sample: { width: 44, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
  layerName: { flexGrow: 1, color: colors.ink, fontFamily: fonts.sans, fontSize: 13.5 },
  switch: {
    position: 'relative',
    width: 34,
    height: 20,
    flexShrink: 0,
    padding: 0,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.controlBorder,
    backgroundColor: colors.raised,
    cursor: 'pointer',
  },
  switchOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  knob: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 14,
    height: 14,
    borderRadius: radius.full,
    backgroundColor: colors.inkMuted,
    transitionProperty: 'left',
    transitionDuration: '120ms',
  },
  knobOn: { left: 16, backgroundColor: colors.onAccent },
  roles: { display: 'flex', marginInline: space.s3, marginBottom: 6, borderRadius: radius.md, borderWidth: 1, borderStyle: 'solid', borderColor: colors.lineStrong, overflow: 'hidden' },
  role: {
    flexGrow: 1,
    flexBasis: 0,
    paddingBlock: 6,
    paddingInline: space.s2,
    borderWidth: 0,
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    color: colors.inkMuted,
    fontFamily: fonts.sans,
    fontSize: 12.5,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  roleOn: { backgroundColor: { default: colors.accent, ':hover': colors.accent }, color: colors.onAccent, fontWeight: 600 },
  steps: { display: 'inline-flex', alignItems: 'center', gap: 2, height: 30, boxSizing: 'border-box', paddingInline: 2, borderRadius: radius.md, borderWidth: 1, borderStyle: 'solid', borderColor: colors.lineStrong, backgroundColor: colors.panel },
  stepButton: {
    width: 24,
    height: 24,
    padding: 0,
    borderWidth: 0,
    borderRadius: radius.sm,
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    color: colors.ink,
    fontSize: 15,
    lineHeight: '24px',
    cursor: 'pointer',
  },
  stepName: { minWidth: 92, paddingInline: 4, textAlign: 'center', color: colors.inkMuted, fontFamily: fonts.mono, fontSize: 11 },
  disabled: { opacity: 0.35, cursor: 'default' },
});

/** Opens on click, closes on Escape or a click outside. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return { open, setOpen, ref };
}

export interface MapMenuItem {
  id: string;
  label: ReactNode;
  meta?: ReactNode;
}

export interface MapMenuProps extends StyleProps {
  /** What the closed button says. */
  trigger: ReactNode;
  /** The accessible name of the button and the menu. */
  label: string;
  sections: ReadonlyArray<{ heading?: string; items: readonly MapMenuItem[] }>;
  value?: string;
  onChange: (id: string) => void;
}

/** A small floating button that opens a list: the views and the flows, or the main doors. */
export function MapMenu({ trigger, label, sections, value, onChange, xstyle, className, style }: MapMenuProps) {
  const { open, setOpen, ref } = usePopover();
  const id = useId();
  return (
    <div ref={ref} {...sx([s.wrap, xstyle], className, style)}>
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} {...stylex.props(s.trigger, shared.focusRing)}>
        {trigger}
        <svg aria-hidden width="8" height="5" viewBox="0 0 8 5" {...stylex.props(s.chevron)}>
          <path d="M1 1l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div id={id} role="menu" aria-label={label} {...stylex.props(s.panel)}>
          {sections.map((section, i) => (
            <div key={section.heading ?? i}>
              {i > 0 && <div aria-hidden {...stylex.props(s.divider)} />}
              {section.heading && <span {...stylex.props(text.label, s.heading)}>{section.heading}</span>}
              {section.items.map(item => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={item.id === value}
                  onClick={() => {
                    onChange(item.id);
                    setOpen(false);
                  }}
                  {...stylex.props(s.item, item.id === value && s.itemChecked, shared.focusRingInset)}
                >
                  <span aria-hidden {...stylex.props(s.check)}>{item.id === value ? '✓' : ''}</span>
                  {item.label}
                  {item.meta && <span {...stylex.props(s.meta)}>{item.meta}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface ViewSelectorProps extends StyleProps {
  /** `lantern`, `whole`, or `flow:<id>`. */
  value: string;
  flows: ReadonlyArray<{ id: string; title: string }>;
  onChange: (view: string) => void;
}

const VIEW_NAMES: Record<string, string> = { lantern: 'Lantern', whole: 'Whole map' };

/** The views of the map: the lantern, the whole map and every flow. You can always go back to the lantern or the whole map. */
export function ViewSelector({ value, flows, onChange, ...rest }: ViewSelectorProps) {
  const name = VIEW_NAMES[value] ?? flows.find(f => `flow:${f.id}` === value)?.title ?? value;
  return (
    <MapMenu
      {...rest}
      label="View"
      trigger={name}
      value={value}
      onChange={onChange}
      sections={[
        { heading: 'View', items: [{ id: 'lantern', label: 'Lantern' }, { id: 'whole', label: 'Whole map' }] },
        ...(flows.length ? [{ heading: 'Flows', items: flows.map(f => ({ id: `flow:${f.id}`, label: f.title })) }] : []),
      ]}
    />
  );
}

export interface MapLayer {
  id: string;
  label: string;
  on: boolean;
  /** A small picture of how the map draws this layer. */
  sample?: ReactNode;
}

export interface LayersControlProps extends StyleProps {
  layers: readonly MapLayer[];
  onToggle: (id: string) => void;
  roles: ReadonlyArray<{ id: string; title: string }>;
  /** The role the map shows. One at a time. */
  role?: string;
  onRole?: (id: string) => void;
  /** How to read the map: what each kind of line and mark means. */
  legend?: ReadonlyArray<{ sample: ReactNode; label: string }>;
}

/** Layers show or hide one kind of thing. Closed, a button with the count of layers that are on. The role is a choice, not a switch. */
export function LayersControl({ layers, onToggle, roles, role, onRole, legend, xstyle, className, style }: LayersControlProps) {
  const { open, setOpen, ref } = usePopover();
  const id = useId();
  const on = layers.filter(l => l.on).length;
  return (
    <div ref={ref} {...sx([s.wrap, xstyle], className, style)}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} {...stylex.props(s.trigger, shared.focusRing)}>
        <span aria-hidden>◫</span>
        Layers
        <span aria-label={`${on} on`} {...stylex.props(s.count)}>{on}</span>
      </button>
      {open && (
        <div id={id} role="group" aria-label="Layers" {...stylex.props(s.panel)}>
          {/* The role first: it changes what the whole map shows. */}
          {roles.length > 0 && onRole && (
            <>
              <span {...stylex.props(text.label, s.heading)}>Role · one at a time</span>
              <div role="radiogroup" aria-label="Role" {...stylex.props(s.roles)}>
                <button type="button" role="radio" aria-checked={role === ''} onClick={() => onRole('')} {...stylex.props(s.role, role === '' && s.roleOn, shared.focusRingInset)}>
                  All
                </button>
                {roles.map(r => (
                  <button key={r.id} type="button" role="radio" aria-checked={r.id === role} onClick={() => onRole(r.id)} {...stylex.props(s.role, r.id === role && s.roleOn, shared.focusRingInset)}>
                    {r.title}
                  </button>
                ))}
              </div>
              <div aria-hidden {...stylex.props(s.divider)} />
            </>
          )}
          {legend && legend.length > 0 && (
            <>
              <span {...stylex.props(text.label, s.heading)}>How to read</span>
              {legend.map(l => (
                <div key={l.label} {...stylex.props(s.layer)}>
                  <span aria-hidden {...stylex.props(s.sample)}>{l.sample}</span>
                  <span {...stylex.props(s.layerName)}>{l.label}</span>
                </div>
              ))}
              <div aria-hidden {...stylex.props(s.divider)} />
            </>
          )}
          <span {...stylex.props(text.label, s.heading)}>Layers</span>
          {layers.map(l => (
            <div key={l.id} {...stylex.props(s.layer)}>
              <span aria-hidden {...stylex.props(s.sample)}>{l.sample}</span>
              <span {...stylex.props(s.layerName)}>{l.label}</span>
              <button type="button" role="switch" aria-checked={l.on} aria-label={l.label} data-layer={l.id} onClick={() => onToggle(l.id)} {...stylex.props(s.switch, l.on && s.switchOn, shared.focusRing)}>
                <span aria-hidden {...stylex.props(s.knob, l.on && s.knobOn)} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface ZoomStepsProps extends StyleProps {
  /** 0 is the farthest step. */
  step: number;
  /** The names of the steps, far to close. */
  steps: readonly string[];
  onChange: (step: number) => void;
}

/** Zoom shows what a thing is made of, in steps, not a scale. */
export function ZoomSteps({ step, steps, onChange, xstyle, className, style }: ZoomStepsProps) {
  const far = step <= 0, close = step >= steps.length - 1;
  return (
    <div role="group" aria-label="Zoom" {...sx([s.steps, xstyle], className, style)}>
      <button type="button" aria-label="Zoom out" disabled={far} onClick={() => onChange(step - 1)} {...stylex.props(s.stepButton, far && s.disabled, shared.focusRing)}>−</button>
      <span aria-live="polite" {...stylex.props(s.stepName)}>{steps[step]}</span>
      <button type="button" aria-label="Zoom in" disabled={close} onClick={() => onChange(step + 1)} {...stylex.props(s.stepButton, close && s.disabled, shared.focusRing)}>+</button>
    </div>
  );
}

/** A plain floating button in the look of the other controls, such as Search. `shortcut` shows its key. */
export function MapButton({ children, shortcut, onClick, xstyle, className, style }: StyleProps & { children: ReactNode; shortcut?: string; onClick: () => void }) {
  return (
    <button type="button" aria-keyshortcuts={shortcut} onClick={onClick} {...sx([s.trigger, shared.focusRing, xstyle], className, style)}>
      {children}
      {shortcut && <kbd aria-hidden {...stylex.props(s.kbd)}>{shortcut}</kbd>}
    </button>
  );
}

/** The row the floating controls sit in. */
export function MapControlBar({ children, xstyle, className, style }: StyleProps & { children: ReactNode }) {
  return <div {...sx([s.bar, xstyle], className, style)}>{children}</div>;
}

const rs = stylex.create({
  group: { display: 'inline-flex', alignItems: 'center', height: 30, boxSizing: 'border-box', padding: 2, gap: 2, borderRadius: radius.md, borderWidth: 1, borderStyle: 'solid', borderColor: colors.lineStrong, backgroundColor: colors.panel },
  label: { paddingInline: 6, fontSize: 12, color: colors.inkMuted, fontFamily: fonts.sans },
  item: {
    height: 24,
    paddingInline: 9,
    borderRadius: 5,
    borderWidth: 0,
    backgroundColor: { default: 'transparent', ':hover': colors.raised },
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 12.5,
    fontWeight: 500,
    cursor: 'pointer',
  },
  on: { backgroundColor: { default: colors.accent, ':hover': colors.accent }, color: colors.onAccent },
});

/** The role the map shows, in the bar: it is the first choice a reader makes, so it is not hidden in a menu. */
export function RoleSwitch({ roles, role, onRole, xstyle, className, style }: StyleProps & { roles: ReadonlyArray<{ id: string; title: string }>; role: string; onRole: (id: string) => void }) {
  if (!roles.length) return null;
  return (
    <div role="radiogroup" aria-label="Role" {...sx([rs.group, xstyle], className, style)}>
      <span {...stylex.props(rs.label)}>As</span>
      {[{ id: '', title: 'Everyone' }, ...roles].map((r) => (
        <button key={r.id} type="button" role="radio" aria-checked={r.id === role} onClick={() => onRole(r.id)} {...stylex.props(rs.item, r.id === role && rs.on, shared.focusRing)}>
          {r.title}
        </button>
      ))}
    </div>
  );
}
