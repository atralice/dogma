import * as stylex from '@stylexjs/stylex';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import { PlacePicture } from './AppMapNode.js';
import { findControls, type Spot } from './findControls.js';
import { actionBrief, controlName, flowStepAt, screenWays, type AppMapView, type ScreenWay } from './model.js';

// Try the app: one screen as a person sees it, what they can do on it, and where each thing takes them. A click goes
// there, as in the app. The map shows where places are; this shows how the app is used, one screen at a time.

const s = stylex.create({
  root: {
    position: 'absolute',
    inset: 0,
    zIndex: 20,
    display: 'grid',
    gridTemplateRows: 'auto minmax(0, 1fr)',
    backgroundColor: colors.canvas,
    color: colors.ink,
    fontFamily: fonts.sans,
  },
  bar: { display: 'flex', flexDirection: 'column', gap: space.s2, paddingBlock: space.s3, paddingInline: space.s4, borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: colors.line },
  barRow: { display: 'flex', alignItems: 'center', gap: space.s2, flexWrap: 'wrap' },
  crumbs: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0, flex: 1 },
  crumb: { color: colors.inkMuted, cursor: 'pointer', backgroundColor: 'transparent', borderWidth: 0, padding: 0, font: 'inherit', fontSize: 13 },
  crumbNow: { color: colors.ink, fontWeight: 600, cursor: 'default' },
  button: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingInline: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.controlBorder,
    backgroundColor: colors.panel,
    color: colors.ink,
    font: 'inherit',
    fontSize: 13,
    cursor: 'pointer',
    ':disabled': { opacity: 0.4, cursor: 'default' },
  },
  on: { backgroundColor: colors.accent, color: colors.onAccent, borderColor: colors.accent },
  body: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(320px, 440px)', minHeight: 0 },
  stage: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: space.s3, padding: space.s6, overflow: 'auto', minHeight: 0 },
  tabs: { display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  // A picker looks like the other buttons: no native arrow, a small chevron in the ink colour.
  picker: {
    maxWidth: 360,
    appearance: 'none',
    paddingRight: 28,
    backgroundImage: 'linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%)',
    backgroundPosition: 'calc(100% - 15px) 50%, calc(100% - 10px) 50%',
    backgroundSize: '5px 5px, 5px 5px',
    backgroundRepeat: 'no-repeat',
  },
  phone: { width: 340, flexShrink: 0, padding: 10, borderRadius: 40, backgroundColor: colors.ink, boxShadow: '0 12px 40px rgba(0,0,0,0.25)' },
  desktop: { width: '100%', maxWidth: 900, flexShrink: 0, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderStyle: 'solid', borderColor: colors.lineStrong, boxShadow: '0 12px 40px rgba(0,0,0,0.2)' },
  address: { display: 'flex', alignItems: 'center', height: 28, paddingInline: space.s3, backgroundColor: colors.raised, color: colors.inkMuted, fontFamily: fonts.mono, fontSize: 12 },
  shot: { display: 'block', width: '100%', height: 'auto' },
  phoneShot: { borderRadius: 30 },
  // The phone fits the window: its picture is never taller than the room under the bar.
  phoneFit: { width: 'auto', maxWidth: '100%' },
  maxH: (maxHeight: number) => ({ maxHeight }),
  phoneBox: { width: 'fit-content', maxWidth: 340 },
  // A picture with the places of its controls over it: a click there does what the control does.
  shotBox: { position: 'relative', display: 'block', lineHeight: 0 },
  // A fitted picture can be narrower than its frame: the box is as wide as the picture, so the spots stay on it.
  shotBoxFit: { width: 'fit-content', maxWidth: '100%', marginInline: 'auto' },
  spot: (x: number, y: number, w: number, h: number) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }),
  spotButton: {
    position: 'absolute',
    padding: 0,
    borderRadius: 8,
    borderWidth: 2,
    borderStyle: 'solid',
    borderColor: { default: 'transparent', ':hover': colors.accent, ':focus-visible': colors.accent },
    backgroundColor: { default: 'transparent', ':hover': 'rgba(127, 127, 127, 0.12)' },
    cursor: 'pointer',
  },
  // The place of a control shows faintly while the pointer is on the screen, so a person sees what is there to click.
  spotShown: { borderStyle: 'dashed', borderColor: colors.accent },
  spotHot: { borderColor: colors.accent, backgroundColor: 'rgba(127, 127, 127, 0.12)' },
  // A control that the person cannot use here (another role's, or an action off the flow) is not a target.
  spotOff: { cursor: 'default', borderColor: 'transparent', backgroundColor: 'transparent' },
  side: { display: 'flex', flexDirection: 'column', gap: space.s4, padding: space.s6, overflow: 'auto', minHeight: 0, borderLeftWidth: 1, borderLeftStyle: 'solid', borderLeftColor: colors.line, backgroundColor: colors.panel },
  muted: { color: colors.inkMuted },
  mono: { fontFamily: fonts.mono, fontSize: 12, color: colors.inkMuted },
  heading: { margin: 0, fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: colors.inkMuted },
  list: { display: 'flex', flexDirection: 'column', margin: 0, padding: 0, listStyle: 'none', borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
  // Hairlines, not boxes: a row for each way.
  way: { display: 'flex', flexDirection: 'column', gap: 6, paddingBlock: 12, paddingInline: 4, borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: colors.line },
  wayLocked: { opacity: 0.5 },
  // The way whose control the pointer is on, on the screen.
  wayHot: { backgroundColor: colors.raised },
  // The way the flow goes on: what to do next.
  wayNext: { paddingInline: 10, borderRadius: radius.md, backgroundColor: colors.accentWash, borderBottomColor: 'transparent' },
  badge: { alignSelf: 'flex-start', paddingInline: 8, borderRadius: radius.full, backgroundColor: colors.accent, color: colors.onAccent, fontSize: 11, fontWeight: 600, lineHeight: '18px' },
  outcomeNext: { borderColor: colors.accent, backgroundColor: colors.accentWash },
  flowNote: { padding: space.s3, borderRadius: radius.md, backgroundColor: colors.accentWash, fontSize: 13, lineHeight: '19px' },
  head: { display: 'flex', alignItems: 'center', gap: space.s2, flexWrap: 'wrap', padding: 0, borderWidth: 0, backgroundColor: 'transparent', color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer', ':disabled': { cursor: 'default' } },
  control: { display: 'inline-flex', alignItems: 'center', height: 26, paddingInline: 10, borderRadius: radius.md, borderWidth: 1, borderStyle: 'solid', borderColor: colors.lineStrong, backgroundColor: colors.panel, fontSize: 13, fontWeight: 600 },
  // As tall as a button: a wide bar is cut to its middle, where its text is, not squashed.
  controlShot: { display: 'block', boxSizing: 'border-box', height: 28, width: 'auto', maxWidth: 120, objectFit: 'cover', borderRadius: radius.sm, borderWidth: 1, borderStyle: 'solid', borderColor: colors.lineStrong },
  thumb: { display: 'block', height: 28, width: 'auto', maxWidth: 56, objectFit: 'cover', objectPosition: 'top', borderRadius: radius.sm, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line },
  note: { fontSize: 12, color: colors.inkMuted },
  dest: { fontSize: 13, fontWeight: 600, textDecorationLine: { default: 'none', ':hover': 'underline' }, textUnderlineOffset: 3 },
  runs: { fontSize: 12.5, lineHeight: '18px', color: colors.inkMuted },
  outcomes: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  outcome: { display: 'inline-flex', alignItems: 'center', gap: 4, minHeight: 24, paddingBlock: 2, paddingInline: 8, borderRadius: 12, textAlign: 'left', borderWidth: 1, borderStyle: 'solid', borderColor: colors.line, backgroundColor: colors.panel, color: colors.ink, font: 'inherit', fontSize: 12, cursor: 'pointer' },
  // A failure says so, quietly: the way that works is what a person reads first.
  outcomeError: { borderStyle: 'dashed', borderColor: colors.line, color: colors.crit },
  chips: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  notFor: { padding: space.s3, borderRadius: radius.md, backgroundColor: colors.critWash, color: colors.crit, fontSize: 13 },
});

export interface MapTryProps extends StyleProps {
  view: AppMapView;
  /** The place to start at: a screen, a state or another place. */
  start: string;
  /** A flow to follow from its first step, in place of `start`. */
  flow?: string;
  /** The role the person plays; '' is every role. */
  role: string;
  onRole: (id: string) => void;
  /** The address of a repo-relative picture. */
  picture?: (path: string) => string;
  onClose: () => void;
  /** Close and select the place on the map. */
  onShow: (id: string) => void;
}

export function MapTry({ view, start, flow: firstFlow, role: mapRole, onRole, picture, onClose, onShow, xstyle, className, style }: MapTryProps) {
  // Where the person went, and the step of the flow each place is (none: off the flow).
  const [flowId, setFlowId] = useState(firstFlow && view.flows.some((f) => f.id === firstFlow) ? firstFlow : '');
  const flow = view.flows.find((f) => f.id === flowId);
  // On a flow, from the selected step when it is one, else from the first.
  const [trail, setTrail] = useState<Array<{ id: string; step?: number }>>(() => (flow ? (flow.steps.includes(start) ? [{ id: start, step: flow.steps.indexOf(start) }] : [{ id: flow.steps[0], step: 0 }]) : [{ id: start }]));
  // With no role chosen on the map, try the screen as the first role it is for.
  const [role, setRole] = useState(() => {
    const x = view.nodes.find((m) => m.id === start);
    const roles = (x?.screen ? view.nodes.find((m) => m.id === x.screen) : x)?.roles ?? [];
    return mapRole || roles[0] || '';
  });
  const pickRole = (id: string) => {
    setRole(id);
    onRole(id);
  };
  const at = trail[trail.length - 1].id;
  const step = trail[trail.length - 1].step;
  const lastStep = [...trail].reverse().find((t) => t.step !== undefined)?.step ?? -1;
  const [more, setMore] = useState(false);
  /** The way whose control the pointer is on, in the list or on the screen: both show it. */
  const [hot, setHot] = useState<string | null>(null);
  const [allIn, setAllIn] = useState(false);
  const byId = new Map(view.nodes.map((n) => [n.id, n]));
  const title = (id: string) => byId.get(id)?.title ?? id;
  // Some states are named with a whole sentence: where room is short, the start of it, with all of it on hover.
  const short = (id: string, n = 36) => (title(id).length > n ? `${title(id).slice(0, n).replace(/[\s:,(]+\S*$/, '')}…` : title(id));
  const n = byId.get(at);
  const screen = byId.get(n?.screen ?? at);
  /** The roles of a place: those of its screen, for a state. */
  const rolesOf = (id: string) => {
    const x = byId.get(id);
    return (x?.screen ? byId.get(x.screen) : x)?.roles ?? [];
  };
  const firstPlace = (f: (typeof view.flows)[number]) => f.steps.find((id) => byId.get(id)?.kind !== 'action') ?? f.steps[0];
  /** A flow can pass from one person to another (an invite reaches the person invited): the role follows, and says so. */
  const [handoff, setHandoff] = useState('');
  const playAs = (id: string, onFlow: boolean) => {
    const roles = rolesOf(id);
    if (!onFlow || !role || roles.length === 0 || roles.includes(role)) return setHandoff('');
    setRole(roles[0]);
    setHandoff(`Another person goes on from here: you now try it as ${view.roles.find((r) => r.id === roles[0])?.title ?? roles[0]}.`);
  };
  const go = (id: string) => {
    setMore(false);
    setAllIn(false);
    playAs(id, !!flow);
    setTrail((t) => (t[t.length - 1].id === id ? t : [...t, { id, step: flow ? flowStepAt(flow.steps, id, lastStep) : undefined }]));
  };
  /** Follow a flow: it starts at its first step. None: the trail goes on from where it is. */
  const follow = (id: string) => {
    const f = view.flows.find((x) => x.id === id);
    setFlowId(id);
    if (f) playAs(firstPlace(f), true);
    setTrail(f ? [{ id: f.steps[0], step: 0 }] : [{ id: at }]);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  if (!n || !screen) return null;
  const { ways: all, menu: menuAll, into } = screenWays(view, at, role);
  // On a flow: the way to its next step, by the flow's own arcs, else by where it lands.
  // An action is not a place here: it runs inside the way that starts it. The next step is the next place, and its
  // arcs are those of the steps in between.
  let nextAt = step === undefined || !flow ? -1 : step + 1;
  while (flow && nextAt > 0 && nextAt < flow.steps.length && byId.get(flow.steps[nextAt])?.kind === 'action') nextAt++;
  const nextId = flow && nextAt > 0 ? flow.steps[nextAt] : undefined;
  const between = flow && step !== undefined && nextId ? flow.segments.slice(step, nextAt) : [];
  const seg = nextId ? { arcs: between.every((x) => x.arcs) ? between.flatMap((x) => x.arcs!) : null } : undefined;
  const placeSteps = flow?.steps.filter((id) => byId.get(id)?.kind !== 'action') ?? [];
  // An action that the flow names as its next step, on the place itself (Crear invitación): its control is the next step.
  const nextAct = flow && step !== undefined && byId.get(flow.steps[step + 1])?.kind === 'action' ? flow.steps[step + 1] : undefined;
  const leads = (w: ScreenWay) =>
    nextAct ? w.action?.id === nextAct : !!nextId && (seg?.arcs?.[0] === w.arc.id || w.to === nextId || w.outcomes.some((o) => o.to === nextId && !o.error));
  // One way is the next step: the flow's own arc when it names one, else the first that leads there.
  const nextWay = [...all, ...menuAll].find((w) => leads(w) && seg?.arcs?.[0] === w.arc.id) ?? [...all, ...menuAll].find(leads);
  const isNext = (w: ScreenWay) => w === nextWay;
  /** Run the action of the flow's next step: the person stays, and the flow goes on past it. */
  const run = (act: string) => setTrail((t) => [...t, { id: at, step: flow!.steps.indexOf(act, step) }]);
  // The flow's way first; a menu item when the flow goes on through the menu.
  const ways = [...menuAll.filter(isNext), ...[...all].sort((p, q) => Number(isNext(q)) - Number(isNext(p)))];
  const menu = menuAll.filter((w) => !isNext(w));
  const nextOutcome = (o: { arc: { id: string }; to: string; error?: boolean }) => !!nextId && !o.error && (seg?.arcs?.includes(o.arc.id) || o.to === nextId);
  // Two places with the same name (an error page in each app) are one way in to a reader.
  const intoOnce = [...new Map(into.map((x) => [`${title(x.from)}|${x.name}`, x])).values()];
  const ownShot = (id: string) => {
    const x = byId.get(id);
    return x?.pictures?.[x.view ?? 'desktop'] ?? x?.picture;
  };
  // A state with no picture of its own shows its screen, and says so.
  const borrowed = !ownShot(at) && at !== screen.id;
  const shotOf = (id: string) => {
    const path = ownShot(id) ?? (byId.get(id)?.screen ? ownShot(byId.get(id)!.screen!) : undefined);
    return path && picture ? picture(path) : undefined;
  };
  const phone = (n.view ?? screen.view) === 'phone';
  const shot = shotOf(at);
  const notFor = role && n.roles.length > 0 && !n.roles.includes(role);
  const roleTitle = (id: string) => view.roles.find((r) => r.id === id)?.title ?? id;
  /** A way into a place that none of this screen's roles can open: it goes on as another person. */
  const crossTo = (to: string) => {
    const [r, h] = [rolesOf(to), rolesOf(at)];
    return r.length > 0 && h.length > 0 && !r.some((x) => h.includes(x)) ? r.map(roleTitle).join(', ') : '';
  };
  // A way to a state of this screen shows that state; a way back to what shows now stays.
  const where = (id: string) => (id === at ? 'Stays here' : byId.get(id)?.screen === screen.id ? `Shows “${short(id, 48)}”` : id === screen.id ? `Back to ${title(id)}` : title(id));

  /** What a click on a way does: go where it leads, or run the action that is the flow's next step. */
  const canTake = (w: ScreenWay) => !w.locked && (!!w.to || (!!nextAct && w.action?.id === nextAct));
  const take = (w: ScreenWay) => (w.to ? go(w.to) : nextAct && w.action?.id === nextAct && run(nextAct));
  // The controls with a picture: the screen shows them where they are, and a click there takes the way.
  const spotted = [...ways, ...menu].filter((w) => w.arc.picture && picture);
  const controls = spotted.map((w) => ({ id: w.arc.id, src: picture!(w.arc.picture!), label: `${w.name}${w.to ? ` → ${where(w.to)}` : ''}`, enabled: canTake(w) }));
  const takeId = (id: string) => {
    const w = spotted.find((x) => x.arc.id === id);
    if (w && canTake(w)) take(w);
  };
  const wayItem = (w: ScreenWay) => {
    const { text: label, note } = controlName(w.name);
    const control = (
      <>
        {/* An icon (‹, ⋮) says what it is with its note. */}
        {w.arc.picture && picture ? <ControlShot src={picture(w.arc.picture)} name={label.length > 1 || !note ? label : note} /> : <span {...stylex.props(s.control)}>{label}</span>}
        {note && !(w.arc.picture && picture && label.length <= 1) && <span {...stylex.props(s.note)}>{note}</span>}
      </>
    );
    return (
      <li key={w.arc.id} data-way={w.arc.id} data-next={isNext(w) || undefined} onMouseEnter={() => setHot(w.arc.id)} onMouseLeave={() => setHot(null)} {...stylex.props(s.way, w.locked && s.wayLocked, isNext(w) && s.wayNext, hot === w.arc.id && s.wayHot)}>
        {isNext(w) && <span {...stylex.props(s.badge)}>Next step of the flow</span>}
        <button type="button" disabled={!canTake(w)} onClick={() => take(w)} aria-label={`${w.name}: ${w.to ? `to ${title(w.to)}` : `runs ${w.action?.title ?? ''}`}`} {...stylex.props(s.head, shared.focusRing)}>
          {control}
          {w.to && (
            <>
              <span aria-hidden>→</span>
              {/* A small picture of where it leads, so two ways with the same name read apart. */}
              {w.to !== at && shotOf(w.to) && <img src={shotOf(w.to)} alt="" decoding="async" loading="lazy" {...stylex.props(s.thumb)} />}
              <span {...stylex.props(s.dest)}>{where(w.to)}</span>
              {crossTo(w.to) && <span {...stylex.props(s.note)}>· for {crossTo(w.to)}</span>}
            </>
          )}
          {w.locked && <span {...stylex.props(s.muted)}>🔒︎ only {(w.arc.lock.length ? w.arc.lock : (w.action ?? byId.get(w.to ?? ''))?.roles ?? []).map(roleTitle).join(', ')}</span>}
        </button>
        {w.arc.inputs.length > 0 && <span {...stylex.props(s.runs)}>You fill in {w.arc.inputs.join(', ')}.</span>}
        {w.action && (
          <span {...stylex.props(s.runs)}>
            Runs “{w.action.title}”{w.action.what ? `: ${actionBrief(w.action.what)}` : '.'}
          </span>
        )}
        {(w.outcomes.length > 0 || w.action) && (
          <span {...stylex.props(s.outcomes)}>
            {/* An action with no way on when it works keeps the person where they are. */}
            {w.action && !w.outcomes.some((o) => !o.error) && <span {...stylex.props(s.outcome)}>✓ Stays here</span>}
            {w.outcomes.map((o) => (
              <button key={o.arc.id} type="button" data-next={nextOutcome(o) || undefined} disabled={w.locked} onClick={() => go(o.to)} {...stylex.props(s.outcome, o.error && s.outcomeError, nextOutcome(o) && s.outcomeNext, shared.focusRing)}>
                {o.error ? '✕ When it fails:' : '✓'} {o.arc.name ? `${o.arc.name} · ` : ''}
                {o.error ? title(o.to) : where(o.to)}
              </button>
            ))}
          </span>
        )}
        {w.changes.length > 0 && <span {...stylex.props(s.runs)}>It also changes {w.changes.map(title).join(', ')}, for {[...new Set(w.changes.flatMap((c) => byId.get(c)?.roles ?? []))].map(roleTitle).join(', ') || 'others'}.</span>}
      </li>
    );
  };

  return (
    <section aria-label={`Try ${screen.title}`} {...sx([s.root, xstyle], className, style)}>
      <div {...stylex.props(s.bar)}>
        {/* Where you are on the first row; how you try it (a flow, a role) on the second, so a narrow window keeps both. */}
        <div {...stylex.props(s.barRow)}>
          <button type="button" disabled={trail.length < 2} onClick={() => setTrail((t) => t.slice(0, -1))} {...stylex.props(s.button, shared.focusRing)}>
            ← Back
          </button>
          <nav aria-label="Where you went" {...stylex.props(s.crumbs)}>
            {trail.map(({ id }, i) => (
              <span key={`${id}${i}`} style={{ display: 'contents' }}>
                {i > 0 && <span aria-hidden {...stylex.props(s.muted)}>›</span>}
                <button type="button" title={title(id)} aria-current={i === trail.length - 1 || undefined} onClick={() => setTrail((t) => t.slice(0, i + 1))} {...stylex.props(s.crumb, i === trail.length - 1 && s.crumbNow, shared.focusRing)}>
                  {short(id)}
                </button>
              </span>
            ))}
          </nav>
          <button type="button" onClick={() => onShow(at)} {...stylex.props(s.button, shared.focusRing)}>
            Show on the map
          </button>
          <button type="button" aria-label="Close" onClick={onClose} {...stylex.props(s.button, shared.focusRing)}>
            ✕
          </button>
        </div>
        <div {...stylex.props(s.barRow)}>
          {view.flows.length > 0 && (
            <select aria-label="Follow a flow" value={flowId} onChange={(e) => follow(e.target.value)} {...stylex.props(s.button, s.picker, shared.focusRing)}>
              <option value="">Follow a flow…</option>
              {/* With a role chosen, its own flows first; the others apart. */}
              {(role ? [`For ${roleTitle(role)}`, 'Other roles'] : ['']).map((g, k) => {
                const mine = (f: (typeof view.flows)[number]) => !role || rolesOf(firstPlace(f)).length === 0 || rolesOf(firstPlace(f)).includes(role);
                const list = view.flows.filter((f) => (k === 0 ? mine(f) : !mine(f)));
                const options = list.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                  </option>
                ));
                if (!list.length) return null;
                return g ? (
                  <optgroup key={g} label={g}>
                    {options}
                  </optgroup>
                ) : (
                  options
                );
              })}
            </select>
          )}
          {view.roles.length > 0 && (
            <span role="radiogroup" aria-label="As" {...stylex.props(s.chips)}>
              <span {...stylex.props(s.muted)} style={{ fontSize: 13, alignSelf: 'center' }}>As</span>
              {[{ id: '', title: 'Everyone' }, ...view.roles].map((r) => (
                <button key={r.id} type="button" role="radio" aria-checked={role === r.id} onClick={() => pickRole(r.id)} {...stylex.props(s.button, role === r.id && s.on, shared.focusRing)}>
                  {r.title}
                </button>
              ))}
            </span>
          )}
        </div>
      </div>
      <div {...stylex.props(s.body)}>
        <div {...stylex.props(s.stage)}>
          {screen.states.length > 0 && (
            // A screen can show many states: one picker, not a row of tabs.
            <label {...stylex.props(s.tabs)}>
              <span {...stylex.props(s.muted)} style={{ fontSize: 13, alignSelf: 'center' }}>
                The screen shows
              </span>
              <select value={at} onChange={(e) => go(e.target.value)} {...stylex.props(s.button, s.picker, shared.focusRing)}>
                {[screen.id, ...screen.states].map((id) => (
                  <option key={id} value={id}>
                    {byId.get(id)?.error ? '⚠ ' : ''}
                    {id === screen.id ? `${title(id)} (as it opens)` : short(id, 60)}
                  </option>
                ))}
              </select>
              <span {...stylex.props(s.muted)} style={{ fontSize: 13, alignSelf: 'center' }}>
                {screen.states.length + 1} states
              </span>
            </label>
          )}
          {borrowed && shot && (
            <span {...stylex.props(s.muted)} style={{ fontSize: 13 }}>
              No picture of “{n.title}” yet: this is the screen as it opens.
            </span>
          )}
          {phone ? (
            <div {...stylex.props(s.phone, s.phoneBox)}>{shot ? <ShotWithSpots src={shot} alt={`Screenshot of ${n.title}`} controls={controls} hot={hot} onHot={setHot} onTake={takeId} xstyle={[s.phoneShot, s.phoneFit]} fit /> : <PlacePicture kind={n.kind === 'state' || n.kind === 'action' ? 'screen' : n.kind} wireframe={n.wireframe ?? screen.wireframe} error={n.error} width={320} />}</div>
          ) : (
            <div {...stylex.props(s.desktop)}>
              <div {...stylex.props(s.address)}>{screen.address ?? n.title}</div>
              {/* A map with no view on its screens can hold a phone picture here: it fits the window too. */}
              {shot ? <ShotWithSpots src={shot} alt={`Screenshot of ${n.title}`} controls={controls} hot={hot} onHot={setHot} onTake={takeId} xstyle={s.phoneFit} fit /> : <PlacePicture kind={n.kind === 'state' || n.kind === 'action' ? 'screen' : n.kind} wireframe={n.wireframe ?? screen.wireframe} error={n.error} width={720} />}
            </div>
          )}
        </div>
        <div {...stylex.props(s.side)}>
          <div>
            <h2 {...stylex.props(n.title.length > 40 ? text.heading : text.title)} style={{ margin: 0 }}>
              {n.title}
            </h2>
            {screen.address && <div {...stylex.props(s.mono)}>{screen.address}</div>}
          </div>
          {flow && (
            <div role="status" {...stylex.props(s.flowNote)}>
              {handoff && <div>{handoff}</div>}
              <strong>{flow.title}</strong>
              {step === undefined
                ? ' · off the flow here: Back goes back to it.'
                : ` · step ${flow.steps.slice(0, step + 1).filter((id) => byId.get(id)?.kind !== 'action').length} of ${placeSteps.length}${nextAct ? `. Next: ${title(nextAct)}, here.` : nextId ? `. Next: ${short(nextId, 48)}.` : '. This is the last step.'}`}
              {nextId && seg && !seg.arcs && !ways.some(isNext) && (
                <>
                  {' '}
                  <button type="button" onClick={() => go(nextId)} {...stylex.props(s.crumb, shared.focusRing)}>
                    Go to the next step
                  </button>
                </>
              )}
            </div>
          )}
          {notFor && <div {...stylex.props(s.notFor)}>{roleTitle(role)} cannot open this place. It is for {n.roles.map(roleTitle).join(', ')}.</div>}
          {n.what && (
            <p {...stylex.props(text.body, s.muted)} style={{ margin: 0 }}>
              {more || actionBrief(n.what) === n.what ? n.what : actionBrief(n.what)?.replace(/ …$/, '')}{' '}
              {actionBrief(n.what) !== n.what && (
                <button type="button" onClick={() => setMore((m) => !m)} {...stylex.props(s.crumb, shared.focusRing)}>
                  {more ? 'Less' : 'More'}
                </button>
              )}
            </p>
          )}
          <h3 {...stylex.props(s.heading)}>What you can do here</h3>
          {ways.length ? <ul {...stylex.props(s.list)}>{ways.map(wayItem)}</ul> : <span {...stylex.props(s.muted)}>Nothing on this place leads on.</span>}
          {menu.length > 0 && (
            <>
              <h3 {...stylex.props(s.heading)}>Menu</h3>
              <span {...stylex.props(s.chips)}>
                {menu.map((w) => (
                  <button key={w.arc.id} type="button" disabled={w.locked || !w.to} onClick={() => w.to && go(w.to)} {...stylex.props(s.outcome, shared.focusRing)}>
                    {w.locked ? '🔒︎ ' : ''}
                    {w.name}
                  </button>
                ))}
              </span>
            </>
          )}
          {into.length > 0 && (
            <>
              <h3 {...stylex.props(s.heading)}>How you get here</h3>
              <span {...stylex.props(s.chips)}>
                {(allIn ? intoOnce : intoOnce.slice(0, 6)).map((x) => (
                  <button key={`${x.from}|${x.name}`} type="button" onClick={() => go(x.from)} {...stylex.props(s.outcome, shared.focusRing)}>
                    {title(x.from)} · {x.name}
                  </button>
                ))}
                {intoOnce.length > 6 && (
                  <button type="button" onClick={() => setAllIn((v) => !v)} {...stylex.props(s.crumb, shared.focusRing)}>
                    {allIn ? 'Fewer' : `${intoOnce.length - 6} more`}
                  </button>
                )}
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * The picture of a control, as the person sees it. An icon or a wide bar does not say what it is: its name goes beside
 * it. A picture that does not load gives its place to the name.
 */
function ControlShot({ src, name }: { src: string; name: string }) {
  const [shape, setShape] = useState<'button' | 'unclear' | 'broken'>('button');
  if (shape === 'broken') return <span {...stylex.props(s.control)}>{name}</span>;
  return (
    <>
      <img
        src={src}
        alt={name}
        onError={() => setShape('broken')}
        onLoad={(e) => {
          const r = e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight);
          if (r < 1.8 || r > 7) setShape('unclear');
        }}
        {...stylex.props(s.controlShot)}
      />
      {shape === 'unclear' && <span {...stylex.props(s.control)}>{name}</span>}
    </>
  );
}

/**
 * A screenshot with the places of its controls over it, found on the picture (findControls): a click there does what
 * the control does, as in the app. A control that the picture does not show has no place: its way is in the list.
 */
function ShotWithSpots({ src, alt, controls, hot, onHot, onTake, fit, xstyle }: { src: string; alt: string; controls: ReadonlyArray<{ id: string; src: string; label: string; enabled: boolean }>; hot: string | null; onHot: (id: string | null) => void; onTake: (id: string) => void; fit?: boolean; xstyle?: stylex.StyleXStyles }) {
  const [spots, setSpots] = useState<Map<string, Spot>>(() => new Map());
  // With `fit`, the picture is as tall as the room from where it starts to the bottom of the window, so all of it shows.
  const box = useRef<HTMLSpanElement>(null);
  const [room, setRoom] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!fit) return;
    const measure = () => box.current && setRoom(Math.max(320, window.innerHeight - box.current.getBoundingClientRect().top - 36));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [fit, src]);
  const [over, setOver] = useState(false);
  const key = controls.map((c) => `${c.id}=${c.src}`).join('|');
  useEffect(() => {
    let live = true;
    setSpots(new Map());
    void findControls(src, controls).then((m) => live && setSpots(m));
    return () => {
      live = false;
    };
    // The controls are the same while their ids and pictures are.
  }, [src, key]);
  return (
    <span ref={box} onMouseEnter={() => setOver(true)} onMouseLeave={() => setOver(false)} {...stylex.props(s.shotBox, fit && s.shotBoxFit)}>
      <img src={src} alt={alt} decoding="async" {...stylex.props(s.shot, xstyle, room !== null && s.maxH(room))} />
      {controls.map((c) => {
        const sp = spots.get(c.id);
        if (!sp) return null;
        return (
          <button
            key={c.id}
            type="button"
            data-spot={c.id}
            aria-label={c.label}
            title={c.label}
            disabled={!c.enabled}
            onClick={() => onTake(c.id)}
            onMouseEnter={() => onHot(c.id)}
            onMouseLeave={() => onHot(null)}
            {...stylex.props(s.spotButton, s.spot(sp.x, sp.y, sp.w, sp.h), over && c.enabled && s.spotShown, hot === c.id && c.enabled && s.spotHot, !c.enabled && s.spotOff, shared.focusRing)}
          />
        );
      })}
    </span>
  );
}
