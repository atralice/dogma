import * as stylex from '@stylexjs/stylex';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import { actionBrief, controlName, screenWays, type AppMapView, type ScreenWay } from './model.js';

// Beside the map: the selected place in words. What a person can do on it, and where each thing leads. A row lights
// its line on the map; a click goes where it leads. The map shows where; this says what.

const s = stylex.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 340,
    display: 'flex',
    flexDirection: 'column',
    gap: space.s3,
    paddingTop: 64,
    paddingInline: space.s4,
    paddingBottom: space.s4,
    overflowY: 'auto',
    boxSizing: 'border-box',
    backgroundColor: colors.panel,
    borderLeftWidth: 1,
    borderLeftStyle: 'solid',
    borderLeftColor: colors.line,
    color: colors.ink,
    fontFamily: fonts.sans,
    zIndex: 6,
  },
  head: { display: 'flex', alignItems: 'flex-start', gap: space.s2 },
  title: { flex: 1, minWidth: 0, margin: 0 },
  mono: { fontFamily: fonts.mono, fontSize: 12, color: colors.inkMuted },
  button: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingInline: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.controlBorder,
    backgroundColor: colors.panel,
    color: colors.ink,
    font: 'inherit',
    fontSize: 12.5,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  // The whole screen, so a page with its form in the middle does not show as blank.
  shot: { display: 'block', width: '100%', height: 190, objectFit: 'contain', backgroundColor: colors.canvas, borderRadius: radius.md, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line },
  heading: { margin: 0, fontSize: 11.5, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: colors.inkMuted },
  list: { display: 'flex', flexDirection: 'column', margin: 0, padding: 0, listStyle: 'none', borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
  row: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    width: '100%',
    paddingBlock: 8,
    paddingInline: 6,
    boxSizing: 'border-box',
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: { default: 'transparent', ':hover': colors.accentWash },
    fontSize: 13,
  },
  rowLocked: { opacity: 0.5 },
  headButton: { display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', padding: 0, borderWidth: 0, backgroundColor: 'transparent', color: 'inherit', font: 'inherit', fontSize: 13, textAlign: 'left', cursor: 'pointer', ':disabled': { cursor: 'default' } },
  lines: { display: 'flex', flexDirection: 'column', gap: 2, paddingLeft: 8 },
  // A place a way ends on: a link of its own.
  group: { display: 'block', fontSize: 12.5, color: colors.inkMuted, lineHeight: '19px' },
  or: { color: colors.inkFaint },
  dest: { display: 'inline', padding: 0, borderWidth: 0, backgroundColor: 'transparent', color: colors.inkMuted, font: 'inherit', fontSize: 12.5, textAlign: 'left', cursor: 'pointer', textDecorationLine: { default: 'none', ':hover': 'underline' } },
  // Whose a line is, when a way forks by role: 'Trainers', 'If not signed in'.
  who: { display: 'inline-block', minWidth: 104, color: colors.ink, fontWeight: 500 },
  line1: { display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', fontSize: 13 },
  control: { fontWeight: 600 },
  placeholder: { fontStyle: 'italic', fontWeight: 500, color: colors.inkMuted },
  note: { fontSize: 11.5, color: colors.inkMuted },
  to: { color: colors.inkMuted },
  small: { fontSize: 12, lineHeight: '17px', color: colors.inkMuted },
  fail: { color: colors.crit },
  // Another role's place: a quiet tag, so a way into another person's app says so.
  other: { paddingInline: 6, borderRadius: radius.full, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line, fontSize: 11, color: colors.inkMuted },
  chips: { display: 'flex', gap: 6, flexWrap: 'wrap' },
});

/** The width of the panel (as in its style): the map gives it this room on its right. */
export const PANEL_W = 340;

export interface MapPlacePanelProps extends StyleProps {
  view: AppMapView;
  /** The selected place. */
  id: string;
  role: string;
  picture?: (path: string) => string;
  /** Light these arcs on the map; none: light none. */
  onHover: (arcs: string[] | null) => void;
  /** Go to a place: select it on the map. */
  onGo: (id: string) => void;
  onTry: () => void;
  /** Show a flow on the map, step by step. */
  onFlow?: (id: string) => void;
  onClose: () => void;
}

export function MapPlacePanel({ view, id, role, picture, onHover, onGo, onTry, onFlow, onClose, xstyle, className, style }: MapPlacePanelProps) {
  const byId = new Map(view.nodes.map((n) => [n.id, n]));
  const title = (x: string) => byId.get(x)?.title ?? x;
  // Some states are named with a whole sentence: its start, here.
  const short = (x: string) => (title(x).length > 44 ? `${title(x).slice(0, 44).replace(/[\s:,(]+\S*$/, '')}…` : title(x));
  const n = byId.get(id);
  if (!n) return null;
  const screen = byId.get(n.screen ?? id) ?? n;
  const { ways, menu } = screenWays(view, id, role);
  // Controls that do the same (three rows of a list that all open the athlete): one row, with how many.
  const merged = [...ways.reduce((m, w) => {
    // Only controls with the same text: different controls keep a row each.
    const k = `${controlName(w.name).text}>${w.action?.id ?? ''}>${w.to ?? ''}>${w.locked}`;
    const prev = m.get(k);
    if (!prev) m.set(k, { ...w, count: 1 });
    else {
      m.set(k, { ...prev, count: prev.count + 1 });
    }
    return m;
  }, new Map<string, ScreenWay & { count: number }>()).values()].map((w) => (w.count > 1 ? { ...w, name: `${controlName(w.name).text} ×${w.count}` } : w));
  const path = n.pictures?.[n.view ?? 'desktop'] ?? n.picture ?? screen.picture;
  /** The roles of a place: those of its screen, for a state. */
  const rolesOf = (x: string) => (byId.get(byId.get(x)?.screen ?? x) ?? byId.get(x))?.roles ?? [];
  const here = rolesOf(id);
  // The journeys (flows) that pass here, of the chosen role when there is one: a click shows the flow on the map.
  const journeys = view.flows.filter((f) => f.steps.some((x) => x === id || x === screen.id) && (!role || f.steps.some((x) => rolesOf(x).includes(role))));
  /** A way into a place that none of this place's roles can open: it goes on as another person. */
  const other = (to: string) => {
    const r = rolesOf(to);
    return r.length > 0 && here.length > 0 && !r.some((x) => here.includes(x)) ? r.map((x) => view.roles.find((v) => v.id === x)?.title ?? x).join(', ') : '';
  };
  /** Where a place is, said for this place: a state of the same screen shows on it. */
  // A state of another screen is that screen, showing the state: 'Programa · Sin entrenamientos'.
  const said = (to: string) => {
    const sc = byId.get(to)?.screen;
    if (to === id) return 'stays here';
    if (sc && sc === (n.screen ?? id)) return `shows “${short(to)}”`;
    return sc ? `${title(sc)} · ${short(to)}` : short(to);
  };
  const roleNames = (x: string) => rolesOf(x).map((r) => view.roles.find((v) => v.id === r)?.title ?? r).join(', ');
  /** The other ways that the check of a door (the app looks at the session first) can send a person, with why. */
  const checkOuts = (to: string) => {
    const via = view.arcs.find((a) => a.kind === 'door' && a.to === to && a.via)?.via;
    if (!via) return [];
    return [...new Map(view.arcs.filter((a) => a.from === via && a.to !== to && a.kind === 'move' && !a.error && byId.has(a.to)).map((a) => [a.to, a])).values()];
  };
  /**
   * Where a way can end, one line each: the place itself with its roles, then the other places that the door's check
   * sends a person to, with why. Only the branches that can happen from here: all of them from a place anyone reaches
   * (sign-in, an action); from a role's place, those for its roles. A signed-in person is never sent to sign in.
   */
  const endings = (to: string, cond?: string): Array<{ to: string; who: string }> => {
    // A role that the place itself is for goes there: it is not on another line too.
    const mine = (r: string) => (here.length ? here.includes(r) : true) && !rolesOf(to).includes(r);
    const outs = checkOuts(to).filter((a) => (rolesOf(a.to).length ? rolesOf(a.to).some(mine) : !here.length));
    if (!outs.length) return [{ to, who: cond ?? '' }];
    return [{ to, who: roleNames(to) || (cond ?? '') }, ...outs.map((a) => ({ to: a.to, who: a.name ?? (roleNames(a.to) || 'If not signed in') }))];
  };
  /** The lines of the places a way ends on: a link each, and whose it is when the way forks. */
  // One line for each role (or reason): its places, each a link, with "or" between them.
  const lines = (list: Array<{ to: string; who: string }>, fork: boolean, arcs: string[]) => {
    // A role is on one line only: the most particular line first (fewest roles), and a role it names is not named again.
    const titles = new Set(view.roles.map((r) => r.title));
    const used = new Set<string>();
    const sorted = [...list].sort((p, q) => p.who.split(', ').length - q.who.split(', ').length);
    const kept: typeof list = [];
    for (const e of sorted) {
      const parts = e.who ? e.who.split(', ') : [];
      if (!parts.length || !parts.every((x) => titles.has(x))) {
        kept.push(e);
        continue;
      }
      const left = parts.filter((x) => !used.has(x));
      left.forEach((x) => used.add(x));
      if (left.length) kept.push({ ...e, who: left.join(', ') });
    }
    const groups = new Map<string, string[]>();
    for (const e of kept) groups.set(fork ? e.who : '', [...(groups.get(fork ? e.who : '') ?? []), e.to]);
    return [...groups].map(([who, tos]) => (
      <span key={who || tos[0]} {...stylex.props(s.group)}>
        {who ? <span {...stylex.props(s.who)}>{who}</span> : null}
        <span>→ </span>
        {tos.map((to, k) => (
          <span key={to}>
            {k > 0 && <span {...stylex.props(s.or)}> or </span>}
            <button type="button" onMouseEnter={() => onHover(arcs)} onClick={() => onGo(to)} {...stylex.props(s.dest, shared.focusRing)}>
              {said(to)}
            </button>
            {!fork && roleTag(to)}
          </span>
        ))}
      </span>
    ));
  };
  const roleTag = (to: string) => other(to) && <span {...stylex.props(s.other)}>for {other(to)}</span>;
  const row = (w: ScreenWay) => {
    const { text: label, note } = controlName(w.name);
    const goes = w.outcomes.filter((o) => !o.error);
    const fails = w.outcomes.filter((o) => o.error);
    const arcs = [w.arc.id, ...w.outcomes.map((o) => o.arc.id)];
    // Every place this way can end on: the place itself, or each result of its action, each through its door's check.
    const ends = w.action
      ? goes.flatMap((o) => endings(o.to, o.arc.name ?? (goes.length > 1 ? roleNames(o.to) : undefined)))
      : w.to
        ? endings(w.to)
        : [];
    const list = [...new Map(ends.map((e) => [e.to, e])).values()];
    const fork = list.length > 1;
    return (
      <li key={w.arc.id} onMouseEnter={() => onHover(arcs)} onMouseLeave={() => onHover(null)} {...stylex.props(s.row, w.locked && s.rowLocked)}>
        <button
          type="button"
          disabled={w.locked}
          onFocus={() => onHover(arcs)}
          onBlur={() => onHover(null)}
          // A way that runs an action opens the action, where every way it ends is; a plain way goes to its place.
          onClick={() => (w.action ? onGo(w.action.id) : w.to && onGo(w.to))}
          {...stylex.props(s.headButton, shared.focusRingInset)}
        >
          {/* A name in parentheses stands for what the app shows there (the person's initials): not a literal label. */}
          <span {...stylex.props(s.control, /^\(.*\)( ×\d+)?$/.test(label) && s.placeholder)}>{label}</span>
          {!fork && <span {...stylex.props(s.to)}>→ {list[0] ? said(list[0].to) : 'stays here'}</span>}
          {!fork && list[0] && roleTag(list[0].to)}
        </button>
        {/* The note that tells two like controls apart, under the name. */}
        {note && <span {...stylex.props(s.note)}>{note}</span>}
        {fork && <span {...stylex.props(s.lines)}>{lines(list, true, arcs)}</span>}
        {w.arc.inputs.length > 0 && <span {...stylex.props(s.small)}>You fill in {w.arc.inputs.join(', ')}.</span>}
        {w.action && <span {...stylex.props(s.small)}>The app runs “{w.action.title}”.</span>}
        {fails.length > 0 && <span {...stylex.props(s.small, s.fail)}>When it fails: {[...new Set(fails.map((o) => title(o.to)))].join(', ')}</span>}
        {w.locked && <span {...stylex.props(s.small)}>🔒︎ not for this role</span>}
      </li>
    );
  };
  if (n.kind === 'action') {
    // An action in words: where a person starts it, what it does, and every way it ends.
    const starts = view.arcs.filter((a) => a.to === id && a.from && a.kind === 'move' && byId.get(a.from)?.kind !== 'action');
    const ends = view.arcs.filter((a) => a.from === id && a.kind === 'move' && byId.has(a.to));
    const changes = [...new Set(view.arcs.filter((a) => a.from === id && a.kind === 'side-effect').map((a) => a.to))];
    // Ways on that go to places of different roles: each says whose it is (log in: athletes to Hoy, trainers to Atletas).
    const fork = new Set(ends.filter((a) => !a.error).map((a) => rolesOf(a.to).join(','))).size > 1;
    return (
      <aside aria-label={`${n.title}: what it does`} {...sx([s.root, xstyle], className, style)}>
        <div {...stylex.props(s.head)}>
          <div {...stylex.props(s.title)}>
            <span {...stylex.props(s.mono)}>Action</span>
            <h2 {...stylex.props(n.title.length > 30 ? text.heading : text.title)} style={{ margin: 0 }}>
              {n.title}
            </h2>
          </div>
          <button type="button" aria-label="Hide the panel" onClick={onClose} {...stylex.props(s.button, shared.focusRing)}>
            ✕
          </button>
        </div>
        {n.what && <span {...stylex.props(s.small)}>{actionBrief(n.what)}</span>}
        <h3 {...stylex.props(s.heading)}>Started from</h3>
        <ul {...stylex.props(s.list)}>
          {starts.map((a) => (
            <li key={a.id} {...stylex.props(s.row)}>
              <button type="button" onMouseEnter={() => onHover([a.id])} onMouseLeave={() => onHover(null)} onClick={() => onGo(a.from!)} {...stylex.props(s.headButton, shared.focusRingInset)}>
                <span {...stylex.props(s.line1)}>
                  <span {...stylex.props(s.control)}>{controlName(a.name ?? title(a.from!)).text}</span>
                  <span {...stylex.props(s.to)}>on {short(a.from!)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <h3 {...stylex.props(s.heading)}>Then</h3>
        <ul {...stylex.props(s.list)}>
          {(() => {
            const goes = ends.filter((a) => !a.error);
            const list = [...new Map(goes.flatMap((a) => endings(a.to, a.name ?? (fork ? roleNames(a.to) : undefined))).map((e) => [e.to, e])).values()];
            return list.length ? (
              <li {...stylex.props(s.row)}>
                <span {...stylex.props(s.control)}>✓ When it works</span>
                <span {...stylex.props(s.lines)}>{lines(list, list.length > 1, goes.map((a) => a.id))}</span>
              </li>
            ) : (
              <li {...stylex.props(s.row, s.small)}>✓ When it works, the person stays where they are.</li>
            );
          })()}
          {ends
            .filter((a) => a.error)
            .map((a) => (
              <li key={a.id} {...stylex.props(s.row)}>
                <span {...stylex.props(s.fail)}>✕ When it fails{a.name ? ` (${a.name})` : ''}</span>
                <span {...stylex.props(s.lines)}>{lines([{ to: a.to, who: '' }], false, [a.id])}</span>
              </li>
            ))}
        </ul>
        {changes.length > 0 && <span {...stylex.props(s.small)}>It also changes {changes.map(short).join(', ')}.</span>}
      </aside>
    );
  }
  return (
    <aside aria-label={`${n.title}: what you can do here`} {...sx([s.root, xstyle], className, style)}>
      <div {...stylex.props(s.head)}>
        <div {...stylex.props(s.title)}>
          <h2 {...stylex.props(n.title.length > 30 ? text.heading : text.title)} style={{ margin: 0 }}>
            {n.title}
          </h2>
          {screen.address && <div {...stylex.props(s.mono)}>{screen.address}</div>}
          {n.what && <div {...stylex.props(s.small)}>{actionBrief(n.what)?.replace(/ …$/, '')}</div>}
        </div>
        <button type="button" aria-label="Hide the panel" onClick={onClose} {...stylex.props(s.button, shared.focusRing)}>
          ✕
        </button>
      </div>
      {path && picture && <img src={picture(path)} alt={`Screenshot of ${n.title}`} decoding="async" {...stylex.props(s.shot)} />}
      <button type="button" onClick={onTry} {...stylex.props(s.button, shared.focusRing)}>
        ▶ Try it, as a person uses it
      </button>
      {journeys.length > 0 && onFlow && (
        <>
          <h3 {...stylex.props(s.heading)}>Journeys through here</h3>
          <span {...stylex.props(s.chips)}>
            {journeys.slice(0, 6).map((f) => (
              <button key={f.id} type="button" onClick={() => onFlow(f.id)} {...stylex.props(s.button, shared.focusRing)}>
                {f.title} →
              </button>
            ))}
          </span>
        </>
      )}
      <h3 {...stylex.props(s.heading)}>What you can do here</h3>
      {ways.length ? <ul {...stylex.props(s.list)}>{merged.map(row)}</ul> : <span {...stylex.props(s.small)}>Nothing on this place leads on.</span>}
      {menu.length > 0 && (
        <>
          <h3 {...stylex.props(s.heading)}>Menu</h3>
          <span {...stylex.props(s.chips)}>
            {menu.map((w) => (
              <button key={w.arc.id} type="button" disabled={w.locked} onMouseEnter={() => onHover([w.arc.id])} onMouseLeave={() => onHover(null)} onClick={() => w.to && onGo(w.to)} {...stylex.props(s.button, shared.focusRing)}>
                {controlName(w.name).text}
              </button>
            ))}
          </span>
        </>
      )}
    </aside>
  );
}
