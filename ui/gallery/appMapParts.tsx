import * as stylex from '@stylexjs/stylex';
import { useState, type ReactNode } from 'react';
import {
  ActionDot,
  AppMapNode,
  ArcLabel,
  Checkbox,
  DoorIcon,
  MapArcs,
  MapCanvas,
  MapFrame,
  MapPointer,
  Select,
  TechBox,
  Text,
  arcPoints,
  arcWidth,
  cardHeight,
  pointAlong,
  spreadLabels,
  type AppMapNodeKind,
  type ArcControl,
  type Box,
  type MapArc,
  type MapFrameVariant,
  type Wireframe,
} from '../src/index.js';
import { colors, radius, space } from '../src/tokens/tokens.stylex.js';

// The app map, one piece at a time. Each card is isolated: its own switches, its own small canvas. The lines use the
// same geometry as the Map page (arcPoints, spreadLabels), so a part here is drawn as the map draws it.

const g = stylex.create({
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(460px, 1fr))', gap: space.s6, width: '100%' },
  card: { display: 'flex', flexDirection: 'column', gap: space.s3, padding: space.s4, borderRadius: radius.md, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line, backgroundColor: colors.panel, minWidth: 0 },
  wide: { gridColumn: '1 / -1' },
  knobs: { display: 'flex', flexWrap: 'wrap', gap: space.s3, alignItems: 'center', minHeight: 30 },
  knob: { display: 'inline-flex', alignItems: 'center', gap: space.s2 },
  stage: { borderRadius: radius.sm, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line, overflow: 'hidden' },
  heading: { margin: 0 },
  at: (left: number, top: number) => ({ position: 'absolute', left, top }),
});

function Part({ title, note, knobs, width = 440, height = 240, wide, children }: { title: string; note?: string; knobs?: ReactNode; width?: number; height?: number; wide?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} {...stylex.props(g.card, wide && g.wide)}>
      <Text as="h3" variant="heading" xstyle={g.heading}>
        {title}
      </Text>
      {note && (
        <Text variant="small" tone="muted">
          {note}
        </Text>
      )}
      {knobs && <div {...stylex.props(g.knobs)}>{knobs}</div>}
      <MapCanvas width={width} height={height} xstyle={g.stage}>
        {children}
      </MapCanvas>
    </section>
  );
}

function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <span {...stylex.props(g.knob)}>
      <Text variant="small" tone="muted" as="span">
        {label}
      </Text>
      <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} options={options.map((o) => ({ value: o, label: o }))} />
    </span>
  );
}

const Flag = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => <Checkbox label={label} checked={on} onChange={(e) => set(e.target.checked)} />;

const W = 120;
const H = cardHeight(W);
const card = (x: number, y: number, w = W): Box => ({ x, y, w, h: cardHeight(w), shape: 'card' });
const dot = (x: number, y: number): Box => ({ x, y, w: 0, h: 0, shape: 'dot' });
type Line = { id: string; from: Box; to: Box; lane?: number; weight?: number | null; tone?: MapArc['tone']; dash?: MapArc['dash']; lit?: boolean; name?: string; control?: ArcControl; inputs?: number; sideEffect?: boolean; locked?: boolean; error?: boolean };

/** Lines and their labels, drawn as the map draws them. */
function Lines({ lines, width, height }: { lines: Line[]; width: number; height: number }) {
  const drawn = lines.map((l) => ({ l, points: arcPoints(l.from, l.to, l.lane ?? 0) }));
  const labels = spreadLabels(drawn.filter((d) => d.l.name).map((d) => ({ l: d.l, at: pointAlong(d.points, 0.5), text: d.l.name! })));
  return (
    <>
      <MapArcs
        width={width}
        height={height}
        arcs={drawn.map(({ l, points }) => ({ id: l.id, points, width: arcWidth(l.weight), tone: l.tone, dash: l.dash, lit: l.lit, arrow: l.to.shape !== 'dot' }))}
      />
      {labels.map(({ l, at }) => (
        <ArcLabel key={l.id} name={l.name} control={l.control} x={at.x} y={at.y} inputs={l.inputs} sideEffect={l.sideEffect} locked={l.locked} error={l.error} lit={l.lit} label={l.name!} />
      ))}
    </>
  );
}

// ------------------------------------------------------------------- the pieces, with switches

const KINDS: readonly AppMapNodeKind[] = ['screen', 'state', 'message', 'third-party', 'cli'];
const WIREFRAMES: readonly Wireframe[] = ['page', 'form', 'list', 'app'];
const DOORS = ['none', 'open', 'locked', 'main', 'main, locked', 'single use', 'clock'] as const;

function PlacePart() {
  const [kind, setKind] = useState<AppMapNodeKind>('screen');
  const [wireframe, setWireframe] = useState<Wireframe>('app');
  const [door, setDoor] = useState<(typeof DOORS)[number]>('main');
  const [stack, setStack] = useState('3');
  const [width, setWidth] = useState('140');
  const [error, setError] = useState(false);
  const [lit, setLit] = useState(true);
  const [selected, setSelected] = useState(false);
  const [copy, setCopy] = useState(false);
  const [pointer, setPointer] = useState(true);
  const doorProps = door === 'none' ? null : { locked: door.includes('locked'), main: door.startsWith('main'), singleUse: door === 'single use', clock: door === 'clock' };
  return (
    <Part
      title="Place"
      note="A card: the wireframe is a hint, never the values. Kind is shape: error frame, envelope, dashed third party, terminal."
      knobs={
        <>
          <Pick label="Kind" value={kind} options={KINDS} onChange={setKind} />
          <Pick label="Wireframe" value={wireframe} options={WIREFRAMES} onChange={setWireframe} />
          <Pick label="Door" value={door} options={DOORS} onChange={setDoor} />
          <Pick label="States" value={stack} options={['0', '2', '3', '5']} onChange={setStack} />
          <Pick label="Width" value={width} options={['96', '120', '140', '180']} onChange={setWidth} />
          <Flag label="Error" on={error} set={setError} />
          <Flag label="Lit" on={lit} set={setLit} />
          <Flag label="Selected" on={selected} set={setSelected} />
          <Flag label="Copy" on={copy} set={setCopy} />
          <Flag label="Pointer" on={pointer} set={setPointer} />
        </>
      }
    >
      <AppMapNode
        kind={kind}
        wireframe={wireframe}
        title={kind === 'message' ? 'Email: invitation' : kind === 'cli' ? 'acme (CLI)' : 'Billing'}
        meta={kind === 'third-party' ? 'third party · Stripe' : kind === 'message' ? 'outside the app' : kind === 'state' ? 'no address' : '/app/settings/billing'}
        error={error}
        x={150}
        y={50}
        width={Number(width)}
        lit={lit}
        selected={selected}
        door={kind === 'state' ? null : doorProps}
        stack={Number(stack) || undefined}
        copy={copy}
        pointer={pointer ? <MapPointer role="owner" /> : undefined}
        label="Place"
        onSelect={() => setSelected(!selected)}
        onDetails={() => setSelected(false)}
      />
    </Part>
  );
}

const CONTROLS: readonly (ArcControl | 'none')[] = ['cta', 'button', 'row', 'plain', 'strong-link', 'link', 'faint-link', 'none'];
const WEIGHT: Record<ArcControl, number> = { cta: 10, button: 6, row: 5, plain: 4, 'strong-link': 3, link: 2, 'faint-link': 1.5 };
const SHAPES = ['forward', 'same column', 'back'] as const;

function ArcPart() {
  const [control, setControl] = useState<ArcControl | 'none'>('cta');
  const [shape, setShape] = useState<(typeof SHAPES)[number]>('forward');
  const [inputs, setInputs] = useState('0');
  const [lanes, setLanes] = useState('1');
  const [sideEffect, setSideEffect] = useState(false);
  const [error, setError] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lit, setLit] = useState(true);
  const a = card(40, 70);
  const b = shape === 'forward' ? card(300, 40) : shape === 'same column' ? card(40, 220) : card(40, 70);
  const from = shape === 'back' ? card(300, 40) : a;
  const to = shape === 'back' ? a : b;
  const weight = control === 'none' ? null : WEIGHT[control];
  const tone: MapArc['tone'] = locked ? 'faint' : error ? 'crit' : 'ink';
  const dash: MapArc['dash'] = locked || error ? 'dashed' : sideEffect ? 'dotted' : 'solid';
  const n = Number(lanes);
  const lines: Line[] = [...Array(n)].map((_, i) => ({
    id: `a${i}`,
    from,
    to,
    lane: i - (n - 1) / 2,
    weight,
    tone,
    dash,
    lit,
    name: i === 0 ? 'Start free' : i === 1 ? 'See pricing' : 'Pricing',
    control: control === 'none' ? undefined : control,
    inputs: Number(inputs),
    sideEffect,
    locked,
    error,
  }));
  return (
    <Part
      title="Arc"
      note="The width follows the weight of the control, and the name has its look. Two controls to one place keep two lines."
      height={340}
      knobs={
        <>
          <Pick label="Control" value={control} options={CONTROLS} onChange={setControl} />
          <Pick label="Shape" value={shape} options={SHAPES} onChange={setShape} />
          <Pick label="Arcs" value={lanes} options={['1', '2', '3']} onChange={setLanes} />
          <Pick label="Inputs" value={inputs} options={['0', '2', '3']} onChange={setInputs} />
          <Flag label="Side effect" on={sideEffect} set={setSideEffect} />
          <Flag label="Error" on={error} set={setError} />
          <Flag label="Locked" on={locked} set={setLocked} />
          <Flag label="Lit" on={lit} set={setLit} />
        </>
      }
    >
      <Lines lines={lines} width={440} height={340} />
      {[from, to].map((bx, i) => (
        <AppMapNode key={i} kind="screen" title={bx === a ? 'Landing' : 'Pricing'} x={bx.x} y={bx.y} width={W} label="Place" />
      ))}
    </Part>
  );
}

function DoorPart() {
  const [locked, setLocked] = useState(false);
  const [main, setMain] = useState(true);
  const [singleUse, setSingleUse] = useState(false);
  const [clock, setClock] = useState(false);
  const [size, setSize] = useState('40');
  return (
    <Part
      title="Door icon"
      note="One icon: the glyph is open or locked, the accent is a main door, a dashed ring is single use."
      height={140}
      knobs={
        <>
          <Flag label="Locked" on={locked} set={setLocked} />
          <Flag label="Main" on={main} set={setMain} />
          <Flag label="Single use" on={singleUse} set={setSingleUse} />
          <Flag label="Clock" on={clock} set={setClock} />
          <Pick label="Size" value={size} options={['22', '30', '40', '64']} onChange={setSize} />
        </>
      }
    >
      <div {...stylex.props(g.at(190, 40))}>
        <DoorIcon locked={locked} main={main} singleUse={singleUse} clock={clock} size={Number(size)} />
      </div>
    </Part>
  );
}

function DotPart() {
  const [selected, setSelected] = useState(false);
  const [open, setOpen] = useState(false);
  const [clock, setClock] = useState(false);
  const [lit, setLit] = useState(true);
  const d = dot(220, 50);
  return (
    <Part
      title="Action dot"
      note="Closed, one dot on its arc. Open, the modules it runs through and the data they touch."
      height={open ? 260 : 120}
      knobs={
        <>
          <Flag label="Open" on={open} set={setOpen} />
          <Flag label="Selected" on={selected} set={setSelected} />
          <Flag label="Clock" on={clock} set={setClock} />
          <Flag label="Lit" on={lit} set={setLit} />
        </>
      }
    >
      <Lines lines={[{ id: 'in', from: dot(20, 50), to: d, weight: 10 }, { id: 'out', from: d, to: dot(420, 50), weight: null }]} width={440} height={open ? 260 : 120} />
      {open && (
        <>
          <MapFrame variant="group" label="Action · Log in" x={20} y={74} width={400} height={170} />
          <Lines lines={[{ id: 'm', from: card(30, 96, 180), to: card(240, 96, 170), tone: 'faint', name: 'uses' }]} width={440} height={260} />
          <TechBox tag="module" title="auth" what="checks the password" x={30} y={96} width={180} label="Module auth" />
          <TechBox tag="module" title="session" what="starts the session" x={240} y={96} width={170} label="Module session" />
          <TechBox tag="ours" title="Our database" what="users · sessions" x={30} y={180} width={180} label="Data source" />
        </>
      )}
      <ActionDot x={d.x} y={d.y} lit={lit} selected={selected} clock={clock} label="Action Log in" onSelect={() => setSelected(!selected)} onOpen={() => setOpen(!open)} />
    </Part>
  );
}

const VARIANTS: readonly MapFrameVariant[] = ['surface', 'zone', 'group', 'lane'];
function FramePart() {
  const [variant, setVariant] = useState<MapFrameVariant>('zone');
  const [selected, setSelected] = useState(false);
  return (
    <Part title="Frame" note="A surface, a zone (an area: it does not close), an open group (dashed), or a technical lane." height={200} knobs={<><Pick label="Variant" value={variant} options={VARIANTS} onChange={setVariant} /><Flag label="Selected" on={selected} set={setSelected} /></>}>
      <MapFrame variant={variant} label={variant === 'lane' ? 'Server' : variant === 'surface' ? 'Web app' : variant === 'zone' ? 'Tickets' : 'Sign up · 3 states'} x={30} y={40} width={380} height={variant === 'lane' ? 1 : 130} selected={selected} onSelect={() => setSelected(!selected)} />
      <TechBox tag="module" title="tickets" x={130} y={90} width={180} label="Module tickets" />
    </Part>
  );
}

// ------------------------------------------------------------------- parts of the map

function BranchPart() {
  const [errors, setErrors] = useState(true);
  const s = card(20, 70), d = dot(250, 113), ok = card(320, 20), bad = card(320, 150);
  const lines: Line[] = [
    { id: 'login', from: s, to: d, weight: 10, name: 'Log in', control: 'cta', inputs: 2 },
    { id: 'ok', from: d, to: ok, weight: null },
    ...(errors ? [{ id: 'bad', from: d, to: bad, weight: null, tone: 'crit' as const, dash: 'dashed' as const }] : []),
  ];
  return (
    <Part title="A branch at an action" note="With the error layer off, the line goes through the dot. On, it forks at the dot." height={260} knobs={<Flag label="Error layer" on={errors} set={setErrors} />}>
      <Lines lines={lines} width={440} height={260} />
      <AppMapNode kind="screen" wireframe="form" title="Log in" meta="/login" x={s.x} y={s.y} width={W} door={{ main: true }} label="Log in" />
      <AppMapNode kind="screen" wireframe="app" title="Dashboard" meta="/app" x={ok.x} y={ok.y} width={W} label="Dashboard" />
      {errors && <AppMapNode kind="state" wireframe="form" error title="Wrong password" x={bad.x} y={bad.y} width={W} label="Wrong password" />}
      <ActionDot x={d.x} y={d.y} label="Action Log in" />
    </Part>
  );
}

function StackPart() {
  const [open, setOpen] = useState(false);
  const s = card(30, 80);
  const states = [card(30 + 180, 190), card(30 + 360, 40), card(30 + 360, 190)];
  const d = dot(300, 80 + H / 2);
  return (
    <Part title="A screen and its states" note="Closed, a deck with a count. Open, the states sit beside it in a dashed frame. Double-click the card." width={560} height={300} wide knobs={<Flag label="Open" on={open} set={setOpen} />}>
      {open && (
        <>
          <MapFrame variant="group" label="Sign up · 3 states" x={10} y={6} width={540} height={286} />
          <Lines
            lines={[
              { id: 'c', from: s, to: d, weight: 10, name: 'Create account', control: 'cta', inputs: 3 },
              { id: 'ok', from: d, to: states[1], weight: null },
              { id: 'bad', from: d, to: states[2], weight: null, tone: 'crit', dash: 'dashed' },
            ]}
            width={560}
            height={300}
          />
          <ActionDot x={d.x} y={d.y} label="Action Create account" />
          <AppMapNode kind="state" wireframe="form" title="Step 2" meta="no address" x={states[0].x} y={states[0].y} width={W} label="Step 2" />
          <AppMapNode kind="state" title="check your email" meta="no address" x={states[1].x} y={states[1].y} width={W} label="check your email" />
          <AppMapNode kind="state" wireframe="form" error title="Email already in use" x={states[2].x} y={states[2].y} width={W} label="Email in use" />
        </>
      )}
      <AppMapNode kind="screen" wireframe="form" title="Sign up" meta="/signup" x={s.x} y={s.y} width={W} door={{}} stack={open ? undefined : 4} label="Sign up" onOpen={() => setOpen(!open)} />
    </Part>
  );
}

function DoorCheckPart() {
  const [errors, setErrors] = useState(true);
  const d = dot(200, 120), inv = card(300, 80), login = card(130, 10), notFound = card(130, 175);
  return (
    <Part title="A door is an arc from outside" note="Its dot holds the lock check and the fetch. The error layer shows where a failed check goes." width={440} height={280} knobs={<Flag label="Error layer" on={errors} set={setErrors} />}>
      <MapArcs width={440} height={280} arcs={[{ id: 'outside', points: [{ x: 6, y: 120 }, { x: d.x, y: d.y }], width: 1.6, tone: 'faint', dash: 'dashed', arrow: false }]} />
      <Lines
        lines={[
          { id: 'in', from: d, to: inv, weight: null },
          ...(errors ? [{ id: 'l', from: d, to: login, weight: null, tone: 'crit' as const, dash: 'dashed' as const }, { id: 'n', from: d, to: notFound, weight: null, tone: 'crit' as const, dash: 'dashed' as const }] : []),
        ]}
        width={440}
        height={280}
      />
      <ArcLabel name="/billing/invoices/:id" control="plain" x={80} y={120} label="Door address" />
      <ActionDot x={d.x} y={d.y} label="Action check the invoice" />
      <AppMapNode kind="screen" wireframe="app" title="Invoice" meta="/billing/invoices/:id" x={inv.x} y={inv.y} width={W} door={{ locked: true }} label="Invoice" />
      {errors && <AppMapNode kind="screen" wireframe="form" title="Log in" x={login.x} y={login.y} width={70} label="Log in" />}
      {errors && <AppMapNode kind="screen" error title="404" x={notFound.x} y={notFound.y} width={70} label="404" />}
    </Part>
  );
}

const ROLES = ['member', 'owner'] as const;
function LockPart() {
  const [role, setRole] = useState<(typeof ROLES)[number]>('member');
  const a = card(30, 60), b = card(290, 60);
  const locked = role !== 'owner';
  return (
    <Part title="A lock comes from the roles of the place" note="Billing has the role owner. The pointer has one role at a time." height={200} knobs={<Pick label="Role" value={role} options={ROLES} onChange={setRole} />}>
      <Lines lines={[{ id: 'b', from: a, to: b, weight: 6, name: 'Billing', control: 'button', locked, tone: locked ? 'faint' : 'ink', dash: locked ? 'dashed' : 'solid' }]} width={440} height={200} />
      <AppMapNode kind="screen" wireframe="app" title="Settings" x={a.x} y={a.y} width={W} pointer={<MapPointer role={role} />} label="Settings" />
      <AppMapNode kind="screen" wireframe="app" title="Billing" meta="roles: owner" x={b.x} y={b.y} width={W} door={{ locked: true }} lit={!locked} label="Billing" />
    </Part>
  );
}

function MessagePart() {
  const [effects, setEffects] = useState(true);
  const act = dot(40, 60), mail = card(110, 110), via = dot(290, 110 + H / 2), dash = card(340, 110, 90);
  return (
    <Part title="A side effect, and a link in a message" note="The action sends the email: dotted, the person does not go there. The link in it goes through the dot of the door it opens." height={240} knobs={<Flag label="Side effects layer" on={effects} set={setEffects} />}>
      <Lines
        lines={[
          ...(effects ? [{ id: 'se', from: act, to: mail, weight: null, dash: 'dotted' as const, name: 'sends the confirm email', sideEffect: true }] : []),
          { id: 'link', from: mail, to: via, weight: 10, name: 'Confirm', control: 'cta' },
          { id: 'door', from: via, to: dash, weight: null },
        ]}
        width={440}
        height={240}
      />
      <ActionDot x={act.x} y={act.y} label="Action Create account" />
      <ActionDot x={via.x} y={via.y} label="Action check the session" />
      <AppMapNode kind="message" title="Email: confirm" meta="outside the app" x={mail.x} y={mail.y} width={W} label="Email" />
      <AppMapNode kind="screen" wireframe="app" title="Dashboard" x={dash.x} y={dash.y} width={90} label="Dashboard" />
    </Part>
  );
}

/** A small lantern: click a place to light it, its arcs and the places they reach. The pointer walks a move arc. */
const MINI = {
  landing: { box: card(20, 30), title: 'Landing', wireframe: 'page' as Wireframe },
  pricing: { box: card(20, 200), title: 'Pricing', wireframe: 'page' as Wireframe },
  signup: { box: card(260, 30), title: 'Sign up', wireframe: 'form' as Wireframe },
  login: { box: card(260, 200), title: 'Log in', wireframe: 'form' as Wireframe },
  dashboard: { box: card(500, 115), title: 'Dashboard', wireframe: 'app' as Wireframe },
};
type MiniId = keyof typeof MINI;
const MINI_ARCS: Array<{ id: string; from: MiniId; to: MiniId; name: string; control: ArcControl }> = [
  { id: 'a1', from: 'landing', to: 'signup', name: 'Start free', control: 'cta' },
  { id: 'a2', from: 'landing', to: 'pricing', name: 'See pricing', control: 'link' },
  { id: 'a3', from: 'pricing', to: 'signup', name: 'Choose a plan', control: 'button' },
  { id: 'a4', from: 'signup', to: 'login', name: 'Log in', control: 'link' },
  { id: 'a5', from: 'login', to: 'dashboard', name: 'Log in', control: 'cta' },
  { id: 'a6', from: 'signup', to: 'dashboard', name: 'Create account', control: 'cta' },
];

function LanternPart() {
  const [trail, setTrail] = useState<MiniId[]>(['landing']);
  const [whole, setWhole] = useState(false);
  const at = trail[trail.length - 1];
  const out = MINI_ARCS.filter((a) => a.from === at);
  const lit = new Set<MiniId>([at, ...out.map((a) => a.to)]);
  const go = (id: MiniId) => (out.some((a) => a.to === id) ? setTrail([...trail, id]) : setTrail([id]));
  const lines: Line[] = MINI_ARCS.filter((a) => whole || a.from === at).map((a) => ({
    id: a.id,
    from: MINI[a.from].box,
    to: MINI[a.to].box,
    weight: { cta: 10, button: 6, link: 2 }[a.control as 'cta'] ?? 4,
    tone: a.from === at && !whole ? 'accent' : 'ink',
    name: a.name,
    control: a.control,
  }));
  if (trail.length > 1 && !whole) lines.push({ id: 'back', from: MINI[at].box, to: MINI[trail[trail.length - 2]].box, lane: 2, weight: 1.5, dash: 'dotted', name: '← Back', sideEffect: true });
  return (
    <Part
      title="The lantern, the pointer and the trail"
      note="Click a lit place: the pointer walks there, and Back leads to where you came from. Click a dark place to start over."
      width={680}
      height={300}
      wide
      knobs={
        <>
          <Flag label="Whole map" on={whole} set={setWhole} />
          <Text variant="small" tone="muted" as="span">
            Trail: {trail.map((t) => MINI[t].title).join(' › ')}
          </Text>
        </>
      }
    >
      <Lines lines={lines} width={680} height={300} />
      {(Object.keys(MINI) as MiniId[]).map((id) => (
        <AppMapNode
          key={id}
          kind="screen"
          wireframe={MINI[id].wireframe}
          title={MINI[id].title}
          x={MINI[id].box.x}
          y={MINI[id].box.y}
          width={W}
          door={id === 'landing' ? { main: true } : null}
          lit={whole || lit.has(id)}
          selected={id === at}
          pointer={id === at ? <MapPointer role="member" /> : undefined}
          label={`Screen ${MINI[id].title}`}
          onSelect={() => go(id)}
        />
      ))}
    </Part>
  );
}

export function AppMapParts() {
  return (
    <div {...stylex.props(g.grid)}>
      <PlacePart />
      <ArcPart />
      <DoorPart />
      <DotPart />
      <FramePart />
      <BranchPart />
      <StackPart />
      <DoorCheckPart />
      <LockPart />
      <MessagePart />
      <LanternPart />
    </div>
  );
}
