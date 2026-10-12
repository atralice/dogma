import * as stylex from '@stylexjs/stylex';
import { useState, type ReactNode } from 'react';
import {
  ActionDot,
  AppMapNode,
  ArcLabel,
  arcWidth,
  cardHeight,
  DoorIcon,
  LayersControl,
  MapArcs,
  MapCanvas,
  MapControlBar,
  MapFrame,
  MapMenu,
  MapPointer,
  TechBox,
  Text,
  ViewSelector,
  ZoomSteps,
  type MapArc,
} from '../src/index.js';
import { colors, radius, space } from '../src/tokens/tokens.stylex.js';

// The building pieces of the app map, laid out as the sheets of the design brief (docs/design/app-map/sheets).

const g = stylex.create({
  sheets: { display: 'flex', flexDirection: 'column', gap: space.s6, width: '100%' },
  sheet: { display: 'flex', flexDirection: 'column', gap: space.s2 },
  canvas: { borderRadius: radius.md, borderWidth: 1, borderStyle: 'solid', borderColor: colors.line, overflow: 'hidden' },
  doors: { display: 'grid', gridTemplateColumns: 'repeat(5, max-content)', alignItems: 'center', gap: space.s4 },
  sampleLine: { display: 'block', width: 40, height: 0, borderTopWidth: 2, borderTopStyle: 'solid', borderTopColor: colors.ink },
  sampleError: { borderTopStyle: 'dashed', borderTopColor: colors.crit },
  sampleDotted: { borderTopStyle: 'dotted' },
  sampleMenu: { borderTopWidth: 1, borderTopColor: colors.inkFaint },
  at: (left: number, top: number) => ({ position: 'absolute', left, top }),
  layer: { zIndex: 3 },
  stage: { position: 'absolute', left: 0, top: 60, width: '100%', height: 240 },
});

function Sheet({ title, height, width = 980, children }: { title: string; height: number; width?: number; children: ReactNode }) {
  return (
    <div {...stylex.props(g.sheet)}>
      <Text variant="label">{title}</Text>
      <MapCanvas width={width} height={height} xstyle={g.canvas}>
        {children}
      </MapCanvas>
    </div>
  );
}

const W = 120;
const H = cardHeight(W);
/** The right middle of a card at x, y. */
const right = (x: number, y: number) => ({ x: x + W, y: y + H / 2 });
const left = (x: number, y: number) => ({ x, y: y + H / 2 });

export function AppMapSheets() {
  const [selected, setSelected] = useState<string | null>('landing');
  const [view, setView] = useState('lantern');
  const [zoom, setZoom] = useState(2);
  const [role, setRole] = useState('member');
  const [layers, setLayers] = useState({ errors: true, effects: true, menu: false, technical: false });
  const toggle = (id: string) => setLayers(l => ({ ...l, [id]: !l[id as keyof typeof l] }));
  const lit = (id: string) => selected === null || ['landing', 'sign-up', 'pricing'].includes(id) || selected !== 'landing';

  const arcs: MapArc[] = [
    { id: 'a1', points: [{ x: 40, y: 77 }, { x: 380, y: 77 }], width: arcWidth(10) },
    { id: 'a2', points: [{ x: 40, y: 177 }, { x: 380, y: 177 }], width: arcWidth(6) },
    { id: 'a3', points: [{ x: 40, y: 277 }, { x: 380, y: 277 }], width: arcWidth(2) },
    { id: 'a4', points: [{ x: 470, y: 64 }, { x: 560, y: 64 }, { x: 640, y: 50 }], width: arcWidth(10) },
    { id: 'a5', points: [{ x: 560, y: 64 }, { x: 640, y: 150 }], width: 1.6, dash: 'dotted', tone: 'ink' },
    { id: 'a6', points: [{ x: 560, y: 64 }, { x: 640, y: 235 }], width: 2, dash: 'dashed', tone: 'crit' },
    { id: 'a7', points: [{ x: 780, y: 100 }, { x: 900, y: 100 }], width: 1.6, dash: 'dashed', tone: 'faint' },
    { id: 'a8', points: [{ x: 780, y: 200 }, { x: 900, y: 200 }], width: 1.2, tone: 'faint' },
    { id: 'a9', points: [{ x: 900, y: 270 }, { x: 840, y: 250 }, { x: 780, y: 270 }], width: 1.6, dash: 'dotted', tone: 'ink' },
  ];

  const selection: MapArc[] = [
    { id: 's1', points: [right(60, 70), left(330, 30)], width: arcWidth(10), tone: selected === 'landing' ? 'accent' : 'ink' },
    { id: 's2', points: [right(60, 70), left(330, 170)], width: arcWidth(2), tone: selected === 'landing' ? 'accent' : 'ink' },
    { id: 's3', points: [right(330, 30), left(560, 100)], width: arcWidth(6), lit: lit('log-in') },
  ];

  return (
    <div {...stylex.props(g.sheets)}>
      <Sheet title="1 · Nodes: screen, error, message, third-party page, CLI, action, data source, module" height={250}>
        <AppMapNode kind="screen" wireframe="app" title="Billing" meta="/app/settings/billing" x={30} y={40} width={W} label="Screen Billing" door={{ locked: true }} />
        <AppMapNode kind="screen" error title="Card declined" x={190} y={40} width={W} label="Screen Card declined, error" />
        <AppMapNode kind="message" title="Email: invitation" meta="outside the app" x={350} y={40} width={W} label="Message invitation" />
        <AppMapNode kind="third-party" title="Stripe Checkout" meta="third party" x={510} y={40} width={W} label="Third-party page Stripe Checkout" />
        <AppMapNode kind="cli" title="acme (CLI)" meta="login · open" x={670} y={40} width={W} label="CLI acme" door={{ main: true }} />
        <MapArcs width={980} height={250} arcs={[{ id: 'x', points: [{ x: 820, y: 190 }, { x: 960, y: 190 }], width: arcWidth(10) }]} />
        <ArcLabel name="Log in" control="cta" x={860} y={190} inputs={['email', 'password']} label="Log in" />
        <ActionDot x={915} y={190} label="Action Log in" />
        <TechBox tag="ours" title="Our database" what="users · sessions" x={830} y={40} width={140} label="Data source Our database" />
        <TechBox tag="module" title="auth" what="sign-in and sessions" x={830} y={100} width={140} label="Module auth" />
      </Sheet>

      <Sheet title="2 · A screen and its states: closed, and open with the error layer on" height={250}>
        <AppMapNode kind="screen" wireframe="form" title="Sign up" meta="/signup" x={40} y={60} width={W} stack={3} door={{}} label="Screen Sign up, 3 states" />
        <MapFrame variant="group" label="Sign up · 3 states" x={240} y={20} width={720} height={215} />
        <MapArcs
          width={980}
          height={250}
          arcs={[
            { id: 'b1', points: [right(270, 60), { x: 600, y: 97 }], width: arcWidth(10), arrow: false },
            { id: 'b2', points: [{ x: 600, y: 97 }, left(790, 50)], width: arcWidth(10) },
            { id: 'b3', points: [{ x: 600, y: 97 }, left(660, 140)], width: 2, dash: 'dashed', tone: 'crit' },
          ]}
        />
        <AppMapNode kind="screen" wireframe="form" title="Sign up" meta="/signup" x={270} y={60} width={W} door={{}} label="Screen Sign up" />
        <ArcLabel name="Create account" control="cta" x={485} y={97} inputs={['name', 'email', 'password']} label="Create account" />
        <ActionDot x={600} y={97} label="Action Create account" />
        <AppMapNode kind="state" title="check your email" meta="no address" x={790} y={50} width={W} label="State check your email" />
        <AppMapNode kind="state" wireframe="form" error title="Email already in use" x={660} y={140} width={W} label="State Email already in use, error" />
      </Sheet>

      <Sheet title="3 · Arcs: weight, move, side effect, inputs, lock, menu, Back" height={320}>
        <MapArcs width={980} height={320} arcs={arcs} />
        <ArcLabel name="Start free" control="cta" x={205} y={77} label="Start free, filled button" />
        <ArcLabel name="Continue with Google" control="button" x={205} y={177} label="Continue with Google, button" />
        <ArcLabel name="See pricing" control="link" x={205} y={277} label="See pricing, text link" />
        <ArcLabel name="Create account" control="cta" inputs={['name', 'email', 'password']} x={510} y={64} label="Create account" />
        <ActionDot x={560} y={64} label="Action Create account" />
        <ArcLabel name="sends the confirm email" sideEffect x={600} y={112} label="sends the confirm email, side effect" />
        <ArcLabel name="Billing" control="button" locked x={840} y={100} label="Billing, locked" />
        <ArcLabel name="Projects" control="row" x={840} y={200} label="Projects, menu" />
        <ArcLabel name="← Back" sideEffect x={840} y={252} label="Back" />
      </Sheet>

      <Sheet title="5 · Doors: open, locked, single use, main, clock" height={120}>
        <div {...stylex.props(g.doors, g.at(30, 30))}>
          <DoorIcon size={34} />
          <DoorIcon size={34} locked />
          <DoorIcon size={34} singleUse />
          <DoorIcon size={34} locked singleUse />
          <DoorIcon size={34} clock />
          <DoorIcon size={34} main />
          <DoorIcon size={34} main locked />
          <DoorIcon size={34} main singleUse />
          <DoorIcon size={34} main locked singleUse />
        </div>
      </Sheet>

      <Sheet title="6 · Light, selection, pointer and controls — click a node" height={300}>
        <div {...stylex.props(g.at(16, 12), g.layer)}>
          <MapControlBar>
            <ViewSelector value={view} onChange={setView} flows={[{ id: 'signup', title: 'Sign up and reach the dashboard' }, { id: 'upgrade', title: 'Upgrade to a paid plan' }]} />
            <MapMenu label="Main doors" trigger="Doors" value="landing" onChange={() => {}} sections={[{ items: [{ id: 'landing', label: 'Landing', meta: '/' }, { id: 'cli', label: 'acme (CLI)', meta: 'acme' }] }]} />
            <LayersControl
              layers={[
                { id: 'errors', label: 'Errors', on: layers.errors, sample: <span {...stylex.props(g.sampleLine, g.sampleError)} /> },
                { id: 'effects', label: 'Side effects', on: layers.effects, sample: <span {...stylex.props(g.sampleLine, g.sampleDotted)} /> },
                { id: 'menu', label: 'Menu arcs', on: layers.menu, sample: <span {...stylex.props(g.sampleLine, g.sampleMenu)} /> },
                { id: 'technical', label: 'Technical', on: layers.technical, sample: '</>' },
              ]}
              onToggle={toggle}
              roles={[{ id: 'anonymous', title: 'Anonymous' }, { id: 'member', title: 'Member' }, { id: 'owner', title: 'Owner' }]}
              role={role}
              onRole={setRole}
            />
            <ZoomSteps step={zoom} steps={['Surfaces', 'Zones', 'Screens', 'Inside a screen']} onChange={setZoom} />
          </MapControlBar>
        </div>
        <div onClick={() => setSelected(null)} {...stylex.props(g.stage)}>
          <MapArcs width={980} height={240} arcs={selection} />
          <AppMapNode kind="screen" title="Landing" meta="/" x={60} y={70} width={W} door={{ main: true }} selected={selected === 'landing'} lit={lit('landing')} onSelect={() => setSelected('landing')} onDetails={() => {}} label="Screen Landing" pointer={<MapPointer role={role} />} />
          <AppMapNode kind="screen" wireframe="form" title="Sign up" x={330} y={30} width={W} selected={selected === 'sign-up'} lit={lit('sign-up')} onSelect={() => setSelected('sign-up')} label="Screen Sign up" />
          <AppMapNode kind="screen" title="Pricing" x={330} y={170} width={W} selected={selected === 'pricing'} lit={lit('pricing')} onSelect={() => setSelected('pricing')} label="Screen Pricing" />
          <AppMapNode kind="screen" wireframe="form" title="Log in" x={560} y={100} width={W} lit={lit('log-in')} selected={selected === 'log-in'} onSelect={() => setSelected('log-in')} label="Screen Log in" />
          <ArcLabel name="Start free" control="cta" x={250} y={80} selected={selected === 'landing'} label="Start free" />
          <ArcLabel name="See pricing" control="link" x={250} y={160} label="See pricing" />
        </div>
      </Sheet>

      <Sheet title="7 · The technical side follows what is lit" height={270}>
        <MapFrame variant="lane" label="Client" x={20} y={14} width={940} height={80} />
        <MapFrame variant="lane" label="Server" x={20} y={150} width={940} height={60} />
        <MapFrame variant="lane" label="Data" x={20} y={210} width={460} height={60} />
        <MapFrame variant="lane" label="Third parties" x={500} y={210} width={460} height={60} />
        <TechBox tag="module" title="auth pages" what="sign-up and log-in" x={120} y={30} width={170} label="Module auth pages" />
        <TechBox tag="module" title="accounts" what="users and sessions" x={330} y={160} width={170} label="Module accounts" />
        <TechBox tag="module" title="email" what="templates and sending" x={560} y={160} width={170} label="Module email" />
        <TechBox tag="ours" title="Our database" what="users · sessions" x={330} y={222} width={170} label="Data source" />
        <TechBox tag="third-party" title="Email provider" x={560} y={222} width={170} label="Service" />
      </Sheet>

      <Sheet title="8 · Zoom: surfaces, zones, and a node in no zone with a copy at the edge of each zone" height={260}>
        <MapFrame variant="surface" label="Web app" x={20} y={20} width={560} height={220} selected onSelect={() => {}} />
        <MapFrame variant="zone" label="Tickets" x={40} y={60} width={240} height={160} />
        <MapFrame variant="zone" label="Billing" x={320} y={60} width={240} height={160} />
        <AppMapNode kind="screen" wireframe="list" title="Search" x={56} y={110} width={70} copy label="Screen Search, a copy" />
        <AppMapNode kind="screen" wireframe="list" title="Tickets" x={160} y={100} width={100} label="Screen Tickets" />
        <AppMapNode kind="screen" wireframe="list" title="Search" x={336} y={110} width={70} copy label="Screen Search, a copy" />
        <AppMapNode kind="screen" wireframe="app" title="Invoices" x={440} y={100} width={100} label="Screen Invoices" />
        <MapFrame variant="surface" label="CLI" x={620} y={20} width={180} height={140} />
        <AppMapNode kind="cli" title="acme" x={650} y={60} width={100} door={{ main: true }} label="CLI acme" />
      </Sheet>
    </div>
  );
}
