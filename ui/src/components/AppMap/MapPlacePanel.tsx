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
  shot: { display: 'block', width: '100%', height: 150, objectFit: 'cover', objectPosition: 'top', borderRadius: radius.md, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line },
  heading: { margin: 0, fontSize: 11.5, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: colors.inkMuted },
  list: { display: 'flex', flexDirection: 'column', margin: 0, padding: 0, listStyle: 'none', borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
  row: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    width: '100%',
    paddingBlock: 8,
    paddingInline: 6,
    borderWidth: 0,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
    backgroundColor: { default: 'transparent', ':hover': colors.accentWash },
    color: 'inherit',
    font: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
  },
  rowLocked: { opacity: 0.5 },
  line1: { display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', fontSize: 13 },
  control: { fontWeight: 600 },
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
  onClose: () => void;
}

export function MapPlacePanel({ view, id, role, picture, onHover, onGo, onTry, onClose, xstyle, className, style }: MapPlacePanelProps) {
  const byId = new Map(view.nodes.map((n) => [n.id, n]));
  const title = (x: string) => byId.get(x)?.title ?? x;
  // Some states are named with a whole sentence: its start, here.
  const short = (x: string) => (title(x).length > 44 ? `${title(x).slice(0, 44).replace(/[\s:,(]+\S*$/, '')}…` : title(x));
  const n = byId.get(id);
  if (!n) return null;
  const screen = byId.get(n.screen ?? id) ?? n;
  const { ways, menu } = screenWays(view, id, role);
  const path = n.pictures?.[n.view ?? 'desktop'] ?? n.picture ?? screen.picture;
  // Where a way takes the person: the place, or where the action sends them when it works.
  const lands = (w: ScreenWay) => w.to ?? w.outcomes.find((o) => !o.error)?.to;
  /** The roles of a place: those of its screen, for a state. */
  const rolesOf = (x: string) => (byId.get(byId.get(x)?.screen ?? x) ?? byId.get(x))?.roles ?? [];
  const here = rolesOf(id);
  /** A way into a place that none of this place's roles can open: it goes on as another person. */
  const other = (to: string) => {
    const r = rolesOf(to);
    return r.length > 0 && here.length > 0 && !r.some((x) => here.includes(x)) ? r.map((x) => view.roles.find((v) => v.id === x)?.title ?? x).join(', ') : '';
  };
  /** Where a place is, said for this place: a state of the same screen shows on it. */
  const said = (to: string) => (to === id ? 'stays here' : byId.get(to)?.screen && byId.get(to)?.screen === (n.screen ?? id) ? `shows “${short(to)}”` : short(to));
  const roleNames = (x: string) => rolesOf(x).map((r) => view.roles.find((v) => v.id === r)?.title ?? r).join(', ');
  /** The other ways that the check of a door (the app looks at the session first) can send a person, with why. */
  const checkOuts = (to: string) => {
    const via = view.arcs.find((a) => a.kind === 'door' && a.to === to && a.via)?.via;
    if (!via) return [];
    return [...new Map(view.arcs.filter((a) => a.from === via && a.to !== to && a.kind === 'move' && !a.error && byId.has(a.to)).map((a) => [a.to, a])).values()];
  };
  /** Why the check sends a person there: its arc's name, else the roles of the place, else no session. */
  const why = (a: { name?: string; to: string }) => a.name ?? (roleNames(a.to) ? `for ${roleNames(a.to)}` : 'if not signed in');
  /** Where a way lands, said in full: the place first, with its roles; then where the door's check can send instead. */
  const landing = (to: string) => {
    // Only the branches that can happen to the person here: all of them from a place anyone reaches (sign-in, an
    // action); from a role's place, those for its roles. A signed-in person is never sent to sign in.
    const outs = checkOuts(to).filter((a) => (here.length ? rolesOf(a.to).some((r) => here.includes(r)) : true));
    return (
      <>
        <span {...stylex.props(s.to)}>→ {said(to)}</span>
        {outs.length > 0 && roleNames(to) ? <span {...stylex.props(s.other)}>{roleNames(to)}</span> : roleTag(to)}
        {outs.length > 0 && (
          <span {...stylex.props(s.small)}>
            Or, by a check of the session: {outs.map((a) => `→ ${short(a.to)} (${why(a)})`).join(', ')}.
          </span>
        )}
      </>
    );
  };
  const roleTag = (to: string) => other(to) && <span {...stylex.props(s.other)}>for {other(to)}</span>;
  const row = (w: ScreenWay) => {
    const { text: label, note } = controlName(w.name);
    const goes = w.outcomes.filter((o) => !o.error);
    // An action with more than one way on (each role to its own place): all of them, and a click shows the action.
    const to = goes.length > 1 ? undefined : lands(w);
    const fails = w.outcomes.filter((o) => o.error);
    return (
      <li key={w.arc.id}>
        <button
          type="button"
          disabled={w.locked}
          onMouseEnter={() => onHover([w.arc.id, ...w.outcomes.map((o) => o.arc.id)])}
          onMouseLeave={() => onHover(null)}
          onFocus={() => onHover([w.arc.id, ...w.outcomes.map((o) => o.arc.id)])}
          onBlur={() => onHover(null)}
          // A way that runs an action opens the action, where every way it ends is; a plain way goes to its place.
          onClick={() => (w.action ? onGo(w.action.id) : to && onGo(to))}
          {...stylex.props(s.row, w.locked && s.rowLocked, shared.focusRingInset)}
        >
          <span {...stylex.props(s.line1)}>
            <span {...stylex.props(s.control)}>{label}</span>
            {note && <span {...stylex.props(s.note)}>{note}</span>}
            {goes.length > 1 ? (
              goes.map((o) => (
                <span key={o.arc.id} {...stylex.props(s.to)}>
                  → {said(o.to)}
                  {/* Each result of a fork says whose it is: log in sends each role home. */}
                  {roleNames(o.to) && new Set(goes.map((g) => roleNames(g.to))).size > 1 ? ` (${roleNames(o.to)})` : ''}
                </span>
              ))
            ) : (
              to ? landing(to) : <span {...stylex.props(s.to)}>→ stays here</span>
            )}
          </span>
          {w.action && <span {...stylex.props(s.small)}>The app runs “{w.action.title}”.</span>}
          {fails.length > 0 && <span {...stylex.props(s.small, s.fail)}>When it fails: {[...new Set(fails.map((o) => title(o.to)))].join(', ')}</span>}
          {w.locked && <span {...stylex.props(s.small)}>🔒︎ not for this role</span>}
        </button>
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
            <li key={a.id}>
              <button type="button" onMouseEnter={() => onHover([a.id])} onMouseLeave={() => onHover(null)} onClick={() => onGo(a.from!)} {...stylex.props(s.row, shared.focusRingInset)}>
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
          {ends.map((a) => (
            <li key={a.id}>
              <button type="button" onMouseEnter={() => onHover([a.id])} onMouseLeave={() => onHover(null)} onClick={() => onGo(a.to)} {...stylex.props(s.row, shared.focusRingInset)}>
                <span {...stylex.props(s.line1)}>
                  <span {...stylex.props(a.error ? s.fail : s.control)}>{a.error ? '✕ When it fails' : '✓ When it works'}</span>
                  {a.error ? <span {...stylex.props(s.to)}>→ {short(a.to)}</span> : landing(a.to)}
                  {fork && !a.error && rolesOf(a.to).length > 0 && <span {...stylex.props(s.other)}>for {rolesOf(a.to).map((x) => view.roles.find((v) => v.id === x)?.title ?? x).join(', ')}</span>}
                </span>
              </button>
            </li>
          ))}
          {!ends.some((a) => !a.error) && <li {...stylex.props(s.small)}>✓ When it works, the person stays where they are.</li>}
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
        </div>
        <button type="button" aria-label="Hide the panel" onClick={onClose} {...stylex.props(s.button, shared.focusRing)}>
          ✕
        </button>
      </div>
      {path && picture && <img src={picture(path)} alt={`Screenshot of ${n.title}`} {...stylex.props(s.shot)} />}
      <button type="button" onClick={onTry} {...stylex.props(s.button, shared.focusRing)}>
        ▶ Try it, as a person uses it
      </button>
      <h3 {...stylex.props(s.heading)}>What you can do here</h3>
      {ways.length ? <ul {...stylex.props(s.list)}>{ways.map(row)}</ul> : <span {...stylex.props(s.small)}>Nothing on this place leads on.</span>}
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
