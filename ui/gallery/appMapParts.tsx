import * as stylex from '@stylexjs/stylex';
import { useState, type ReactNode } from 'react';
import {
  ActionDot,
  AppBar,
  AppBarSpacer,
  AppMap,
  Breadcrumb,
  AppMapNode,
  ArcLabel,
  Checkbox,
  LayersControl,
  MapControlBar,
  TextLink,
  ViewSelector,
  Wordmark,
  ZoomSteps,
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
  type AppMapProps,
  type ArcControl,
  type TechBoxTag,
  type Box,
  type MapArc,
  type MapFrameVariant,
  type Wireframe,
} from '../src/index.js';
import { shared } from '../src/lib/styles.js';
import { colors, radius, space } from '../src/tokens/tokens.stylex.js';
import { EXAMPLES } from './appMapExamples.js';

// The app map page of the gallery. First each smallest part alone, with its own switches and a small canvas; the
// lines use the geometry of the Map page (arcPoints, spreadLabels). Then the parts put together: example maps drawn
// by the real AppMap, each on its own page with the map on the whole screen, so they act as the Map page does.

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

const ARC_CONTROLS: readonly (ArcControl | 'none')[] = CONTROLS;
function ArcNamePart() {
  const [control, setControl] = useState<ArcControl | 'none'>('button');
  const [inputs, setInputs] = useState('0');
  const [sideEffect, setSideEffect] = useState(false);
  const [error, setError] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lit, setLit] = useState(true);
  const [selected, setSelected] = useState(false);
  const [opened, setOpened] = useState(0);
  return (
    <Part
      title="Arc name"
      note="The name of an arc has the look of its control. A click selects it; a second click opens its details."
      height={120}
      knobs={
        <>
          <Pick label="Control" value={control} options={ARC_CONTROLS} onChange={setControl} />
          <Pick label="Inputs" value={inputs} options={['0', '1', '3']} onChange={setInputs} />
          <Flag label="Side effect" on={sideEffect} set={setSideEffect} />
          <Flag label="Error" on={error} set={setError} />
          <Flag label="Locked" on={locked} set={setLocked} />
          <Flag label="Lit" on={lit} set={setLit} />
        </>
      }
    >
      <ArcLabel
        name={control === 'none' ? 'when the email is sent' : 'Create account'}
        control={control === 'none' ? undefined : control}
        x={220}
        y={50}
        inputs={Number(inputs)}
        sideEffect={sideEffect}
        error={error}
        locked={locked}
        lit={lit}
        selected={selected}
        label="Create account"
        onSelect={() => setSelected(!selected)}
        onDetails={() => setOpened(opened + 1)}
      />
      {opened > 0 && (
        <div {...stylex.props(g.at(16, 92))}>
          <Text variant="small" tone="muted">
            details opened {opened}×
          </Text>
        </div>
      )}
    </Part>
  );
}

const TAGS: readonly TechBoxTag[] = ['module', 'ours', 'third-party'];
function TechBoxPart() {
  const [tag, setTag] = useState<TechBoxTag>('module');
  const [lit, setLit] = useState(true);
  const [selected, setSelected] = useState(false);
  const text = { module: ['Auth', 'checks the password'], ours: ['Our database', 'accounts, sessions'], 'third-party': ['Stripe', 'takes the payment'] }[tag];
  return (
    <Part title="Technical box" note="The technical layer: a module, data that is ours, or a service of another company." height={120} knobs={<><Pick label="Tag" value={tag} options={TAGS} onChange={setTag} /><Flag label="Lit" on={lit} set={setLit} /><Flag label="Selected" on={selected} set={setSelected} /></>}>
      <TechBox tag={tag} title={text[0]} what={text[1]} x={120} y={34} width={200} lit={lit} selected={selected} label={`${tag} ${text[0]}`} onSelect={() => setSelected(!selected)} />
    </Part>
  );
}

const STEPS = ['Surfaces', 'Zones', 'Screens', 'Inside'];
function ControlsPart() {
  const [view, setView] = useState('lantern');
  const [layers, setLayers] = useState({ errors: true, sideEffects: true, menu: false, technical: false });
  const [role, setRole] = useState('member');
  const [step, setStep] = useState(2);
  const names: Record<keyof typeof layers, string> = { errors: 'Errors', sideEffects: 'Side effects', menu: 'Menu arcs', technical: 'Technical' };
  return (
    <section aria-label="Controls" {...stylex.props(g.card)}>
      <Text as="h3" variant="heading" xstyle={g.heading}>
        Controls
      </Text>
      <Text variant="small" tone="muted">
        The view, the layers with the role, and the zoom steps. Each one works alone here; in the map they drive the map.
      </Text>
      <MapControlBar>
        <ViewSelector value={view} flows={[{ id: 'sign-up', title: 'Sign up' }]} onChange={setView} />
        <LayersControl
          layers={(Object.keys(names) as Array<keyof typeof layers>).map((id) => ({ id, label: names[id], on: layers[id] }))}
          onToggle={(id) => setLayers({ ...layers, [id]: !layers[id as keyof typeof layers] })}
          roles={[{ id: 'member', title: 'Member' }, { id: 'owner', title: 'Owner' }]}
          role={role}
          onRole={setRole}
        />
        <ZoomSteps step={step} steps={STEPS} onChange={setStep} />
      </MapControlBar>
      <Text variant="small" tone="faint">
        view {view} · role {role} · {STEPS[step].toLowerCase()} · layers on: {(Object.keys(layers) as Array<keyof typeof layers>).filter((k) => layers[k]).map((k) => names[k].toLowerCase()).join(', ')}
      </Text>
    </section>
  );
}

// ------------------------------------------------------------------- the parts put together, each on its own page

interface ExampleDef extends Omit<AppMapProps, 'view' | 'label'> {
  id: keyof typeof EXAMPLES;
  title: string;
  note: string;
  /** What to do to see the idea of the example. */
  tryIt: string[];
}

/** The examples. Each one opens on its own page, with the map on the whole screen, as on the Map page. */
const EXAMPLE_PAGES: ExampleDef[] = [
  {
    id: 'flow',
    title: 'A flow',
    note: 'The steps of a flow in order. Between two steps, the heaviest way, through the action dots. A step with no way to the next shows a gap.',
    initialView: 'flow:sign-up',
    tryIt: ['Pick Lantern or Whole map in View, then pick the flow again.', 'The gap is where the person opens their inbox: no arc in the map goes there.'],
  },
  {
    id: 'zone',
    title: 'Zones',
    note: 'Zones are areas of one surface. The dashboard is in no zone: it sits between the zones, because it leads into both.',
    initialStep: 1,
    tryIt: ['Click the name of a zone: its places light, with a copy of each place in no zone that leads in.', 'Zoom in one step to see the screens.'],
  },
  {
    id: 'surfaces',
    title: 'Surfaces',
    note: 'Each surface is a band with its own main door. The farthest zoom step shows only the surfaces.',
    initialView: 'whole',
    initialStep: 1,
    tryIt: ['Zoom out to Surfaces, then in again.', 'Pick Lantern in View, then select Landing: Sign up and Log in light in the next band.'],
  },
  {
    id: 'branch',
    title: 'A branch at an action',
    note: 'The action decides where the person goes. With the error layer on, the line forks at the dot; off, it goes straight through.',
    tryIt: ['Switch Errors off in Layers.', 'Double-click the dot: it opens, with the modules it runs through.'],
  },
  {
    id: 'states',
    title: 'A screen and its states',
    note: 'Closed, a screen is a deck with a count. Open, its states sit beside it in a dashed frame, and their arcs come from them.',
    tryIt: ['Double-click Sign up, or zoom in to Inside.', 'Select a state: the lantern lights where it leads.'],
  },
  {
    id: 'door',
    title: 'Doors',
    note: 'A door is an arc from outside: the icon on a card. It is open or locked, a main door, or single use. A clock door starts an action on a schedule. Invoice has the dot of a door check in its data, but the map does not draw that dot yet.',
    initialView: 'whole',
    tryIt: ['Pick Lantern in View, then select the dashed dot: time starts it, and the lantern lights the email it sends.', 'Open Doors to go to a main door of the map.'],
  },
  {
    id: 'roles',
    title: 'Roles and locks',
    note: 'The pointer has one role at a time. An arc to a place of other roles is locked: the walk stops there.',
    initialRole: 'member',
    tryIt: ['Select Owner in Layers: Billing settings opens.', 'Click Team: the pointer walks there, and the trail keeps the path.'],
  },
  {
    id: 'message',
    title: 'A side effect and a message',
    note: 'The action sends an email: the dotted arc is a side effect, the person does not go there. The person then follows the link in the email to Join, which has a single-use door.',
    initialView: 'whole',
    tryIt: ['Switch Side effects off in Layers.', 'Pick Lantern in View, then select the email: the lantern lights Join.'],
  },
  {
    id: 'message',
    title: 'The technical layer',
    note: 'Under the lit places: the modules they run through, one step of what those use, and the data and services they touch.',
    initialSelected: 'send-invite',
    initialLayers: { technical: true },
    tryIt: ['Select another place: the technical layer follows the light.'],
  },
  {
    id: 'app',
    title: 'A whole small app',
    note: 'Every idea above in one map: three surfaces, two zones, two flows, roles, doors, states, messages and a clock door.',
    tryIt: ['Walk from Landing to an invoice and pay it.', 'Open View and pick Pay an invoice.', 'Press / to search for a place.'],
  },
];

const slugOf = (e: ExampleDef) => e.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The address of the app map page, or of one example on it. It keeps the light theme. */
export const appMapHref = (theme: 'dark' | 'light', example?: string) => {
  const p = new URLSearchParams({ page: 'app-map' });
  if (example) p.set('example', example);
  if (theme === 'light') p.set('theme', 'light');
  return `?${p}`;
};

const e = stylex.create({
  page: { display: 'grid', gridTemplateRows: 'auto auto minmax(0, 1fr)', height: '100vh' },
  strip: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: space.s4,
    rowGap: 2,
    paddingBlock: space.s2,
    paddingInline: space.s4,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  main: { minHeight: 0 },
  pick: { width: 'auto', flexGrow: 0, flexShrink: 0 },
});

/**
 * One example on its own page: the gallery bar, one line about the example, and the whole map under them, with the
 * address and the shortcuts of the Map page.
 */
export function AppMapExample({ slug, home, theme, actions }: { slug: string; home: string; theme: 'dark' | 'light'; actions?: ReactNode }) {
  const example = EXAMPLE_PAGES.find((x) => slugOf(x) === slug);
  const q = new URLSearchParams(location.search);
  const title = example?.title ?? `No example "${slug}"`;
  return (
    <div {...stylex.props(e.page)}>
      <AppBar>
        <Wordmark />
        <Breadcrumb items={[{ label: 'Components', href: home }, { label: 'App map', href: appMapHref(theme) }]} />
        <Select
          aria-label="Example"
          xstyle={e.pick}
          value={slug}
          onChange={(ev) => location.assign(appMapHref(theme, ev.target.value))}
          options={EXAMPLE_PAGES.map((x) => ({ value: slugOf(x), label: x.title }))}
        />
        <AppBarSpacer />
        {actions}
      </AppBar>
      <div {...stylex.props(e.strip)}>
        <Text variant="small" tone="muted" as="span">
          {example?.note}
        </Text>
        {example?.tryIt.map((t) => (
          <Text key={t} variant="small" tone="faint" as="span">
            · {t}
          </Text>
        ))}
      </div>
      <main {...stylex.props(e.main)}>
        <h1 {...stylex.props(shared.visuallyHidden)}>{title}</h1>
        {example && (
          <AppMap
            view={EXAMPLES[example.id]}
            label={`Example: ${title}`}
            height="100%"
            syncUrl
            shortcuts
            {...omit(example)}
            initialSelected={q.get('node') ?? example.initialSelected}
            initialView={q.get('view') ?? example.initialView}
          />
        )}
      </main>
    </div>
  );
}

/** The props of the map in an example: all but what the page shows about it. */
function omit({ id: _id, title: _title, note: _note, tryIt: _tryIt, ...props }: ExampleDef) {
  return props;
}

const x = stylex.create({
  page: { display: 'flex', flexDirection: 'column', gap: space.s8 },
  intro: { display: 'flex', flexDirection: 'column', gap: space.s2, maxWidth: 760 },
  group: { display: 'flex', flexDirection: 'column', gap: space.s4 },
  try: { margin: 0, paddingLeft: space.s4, display: 'flex', flexDirection: 'column', gap: 2 },
});

/** The app map page of the gallery: the smallest parts, then a link to the page of each example. */
export function AppMapPage({ theme }: { theme: 'dark' | 'light' }) {
  return (
    <div {...stylex.props(x.page)}>
      <div {...stylex.props(x.intro)}>
        <Text as="h1" variant="display">
          The app map, part by part
        </Text>
        <Text tone="muted">
          First the smallest parts, each alone with its switches. Then the parts put together: each example opens on its own
          page as the real map of the Map page, on a small invoicing app. Core makes its graph and the design system lays it
          out, as for a repo.
        </Text>
      </div>

      <div {...stylex.props(x.group)}>
        <Text as="h2" variant="heading">
          Smallest parts
        </Text>
        <div {...stylex.props(g.grid)}>
          <PlacePart />
          <DoorPart />
          <ArcPart />
          <ArcNamePart />
          <DotPart />
          <TechBoxPart />
          <FramePart />
          <ControlsPart />
        </div>
      </div>

      <div {...stylex.props(x.group)}>
        <Text as="h2" variant="heading">
          Put together
        </Text>
        <div {...stylex.props(g.grid)}>
          {EXAMPLE_PAGES.map((e) => (
            <section key={slugOf(e)} aria-label={e.title} {...stylex.props(g.card)}>
              <Text as="h3" variant="heading" xstyle={g.heading}>
                <TextLink href={appMapHref(theme, slugOf(e))}>{e.title} →</TextLink>
              </Text>
              <Text variant="small" tone="muted">
                {e.note}
              </Text>
              <ul {...stylex.props(x.try)}>
                {e.tryIt.map((t) => (
                  <li key={t}>
                    <Text variant="small" tone="faint" as="span">
                      {t}
                    </Text>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
