import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import * as stylex from '@stylexjs/stylex';
import './gallery.css';
import { AppMapSheets } from './appMap.js';
import { AppMapExample, AppMapPage } from './appMapParts.js';
import { shared } from '../src/lib/styles.js';
import { colors, radius, space } from '../src/tokens/tokens.stylex.js';
import {
  AppBar,
  AppBarSpacer,
  Avatar,
  AvatarStack,
  Breadcrumb,
  BranchSwitcher,
  Checkbox,
  CheckboxGroup,
  ChoiceGroup,
  CopyButton,
  Field,
  NavTabs,
  Page,
  PageHeader,
  Person,
  Select,
  TextArea,
  TextInput,
  BusFactor,
  Button,
  Callout,
  CellTitle,
  ActivityCalendar,
  ChangePulse,
  TrendChart,
  CodeBlock,
  CommandCliItem,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPalette,
  matches,
  Coverage,
  CritBadge,
  CriticalMark,
  DataTable,
  DecisionGate,
  DecisionList,
  Disclosure,
  InlineCode,
  KeyValue,
  LinkButton,
  List,
  ListItem,
  Label,
  Text,
  TextLink,
  MapCanvas,
  MapEdges,
  MapLane,
  MapNode,
  BareModal,
  Modal,
  ModalBody,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  Tooltip,
  ModeSwitch,
  OwnerList,
  PackBudget,
  Panel,
  PanelBody,
  PanelHeader,
  PulseLegend,
  Readout,
  ReadoutStrip,
  RepoCrumb,
  SearchTrigger,
  Sparkline,
  SubjectId,
  SyncStatus,
  Tabs,
  Tag,
  ThemeRoot,
  type Column,
  type Mode,
  type Theme,
  Wordmark,
} from '../src/index.js';
import { apps, d6, editPrompt, features, ownersOf, packSegments, people, activity, pulse, pulseAxis, surfaces, trends, modules, type FeatureRow } from './data.js';

const g = stylex.create({
  section: {
    paddingBlock: 28,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
    scrollMarginTop: space.s4,
  },
  sectionHead: { display: 'flex', alignItems: 'baseline', gap: space.s3, marginBottom: space.s4 },
  row: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 20 },
  help: {
    borderBottomWidth: 1,
    borderBottomStyle: 'dotted',
    borderBottomColor: colors.inkFaint,
    cursor: 'help',
  },
  focusable: { display: 'inline-flex', borderRadius: radius.xs },
  framed: { borderWidth: 1, borderStyle: 'solid', borderColor: colors.line, borderRadius: radius.md },
  navLink: { textDecoration: 'none' },
  page: { minHeight: '100vh' },
  main: { maxWidth: 1120, marginInline: 'auto', paddingTop: space.s8, paddingInline: space.s6, paddingBottom: 64 },
  headline: { marginTop: space.s2, marginBottom: space.s6, fontSize: 34, lineHeight: '40px' },
  nav: { display: 'flex', flexWrap: 'wrap', rowGap: 6, columnGap: space.s2, marginBottom: space.s2 },
  scrollX: { maxWidth: '100%', overflowX: 'auto' },
  full: { width: '100%' },
  gap: { width: space.s6 },
  stack: { display: 'grid', gap: space.s3 },
  tableMin: { minWidth: 820 },
  w440: { width: 440 },
  w380: { width: 380 },
  stackGap: { marginTop: space.s3 },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: space.s6, width: '100%', alignItems: 'start' },
  navTabs: { paddingInline: space.s6 },
  break: { flexBasis: '100%', height: 0 },
  avatarRow: { display: 'inline-flex', alignItems: 'center', gap: space.s3 },
  pageDemo: { paddingBlock: space.s6 },
  twoCol: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: space.s6 },
});

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function Section({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return (
    <section id={slug(name)} {...stylex.props(g.section)}>
      <div {...stylex.props(g.sectionHead)}>
        <Text as="h2" variant="heading">
          {name}
        </Text>
        {note && (
          <Text variant="small" tone="faint">
            {note}
          </Text>
        )}
      </div>
      <div {...stylex.props(g.row)}>{children}</div>
    </section>
  );
}

/** Keep in sync with the <Section name> values below; drives the jump links. */
const SECTIONS = [
  'Button',
  'CopyButton',
  'Field · TextInput · Select',
  'Checkbox · ChoiceGroup',
  'ModeSwitch · Tabs',
  'Page · PageHeader · Breadcrumb · NavTabs',
  'Person · Avatar · AvatarStack',
  'SubjectId · Tag · CritBadge',
  'CriticalMark',
  'OwnerList · BusFactor · Coverage',
  'Readout · ReadoutStrip',
  'ChangePulse · Sparkline',
  'TrendChart · ActivityCalendar',
  'Panel · DataTable',
  'DecisionGate',
  'PackBudget · CodeBlock · KeyValue',
  'List · Callout · Disclosure · TextLink',
  'Map',
  'App map',
  'App map · parts',
  'CommandPalette',
  'Modal',
  'Tooltip',
  'AppBar pieces',
];

const galleryBranches = [
  { name: 'main', hint: 'production' },
  { name: 'claude/map-any-branch-c6ae4c', hint: '#50' },
  { name: 'feature/tickets-41-40', hint: '#48' },
  { name: 'ticket/40-numbers-lower', hint: '#47' },
  { name: 'decide/d12-d15-answers' },
  { name: 'docs/product-spec-v2' },
];

/** A critical part only one person (or nobody) can own. */
const atRisk = (f: FeatureRow) => f.critical && f.owners.length <= 1;

const antonio = people[0];
const mapPack = features.find((f) => f.id === 'map-pack')!;
const criticalFeatures = features.filter((f) => f.critical).length;
const ownedParts = surfaces.filter((s) => s.owners.length > 0).length + features.filter((f) => f.owners.length > 0).length;
const subjectCount = surfaces.length + features.length + modules.length;
const unownedModules = modules.filter((z) => z.owners.length === 0).length;
/** Fewest owners on any critical feature. */
const criticalOwnerCounts = features.filter((f) => f.critical).map((f) => f.owners.length);
const busFactor = criticalOwnerCounts.length > 0 ? Math.min(...criticalOwnerCounts) : null;

const columns: Column<FeatureRow>[] = [
  { key: 'feature', header: 'Feature', render: (f) => <CellTitle title={f.title} sub={<SubjectId subject={`feature:${f.id}`} />} /> },
  { key: 'reach', header: 'Reach', render: (f) => <Text variant="small" tone="muted">{f.reach}</Text> },
  { key: 'crit', header: 'Critical', render: (f) => (f.critical ? <CriticalMark /> : <Text variant="small" tone="faint">—</Text>) },
  { key: 'owner', header: 'Owner', render: (f) => <OwnerList people={ownersOf(f.owners)} /> },
  { key: 'bus', header: <Tooltip content="People who own it"><span tabIndex={0} {...stylex.props(g.help, shared.focusRing)}>Bus</span></Tooltip>, render: (f) => <BusFactor count={f.owners.length} risk={atRisk(f)} /> },
  { key: 'cov', header: <Tooltip content="People who recorded map explain, of those expected"><span tabIndex={0} {...stylex.props(g.help, shared.focusRing)}>Explained</span></Tooltip>, render: (f) => <Coverage explained={f.explained} touched={f.touched} total={f.total} low={f.critical && f.explained < f.total} /> },
  { key: 'week', header: '7d', align: 'end', render: (f) => <Sparkline values={f.week} /> },
];

const paletteSubjects = [
  ...features.map((f) => ({ value: `feature:${f.id}`, label: f.title, icon: '◆', meta: <SubjectId subject={`feature:${f.id}`} /> })),
  ...modules.map((z) => ({ value: `module:${z.id}`, label: z.id, icon: '▭', meta: `module · ${z.paths[0]}` })),
];
const paletteCommands = ['map pack', 'map pack feature:map-pack', 'map check web/src/lib/auth.ts', 'map validate'];

/** The gallery's palette: renders only the items matching the query. */
function Palette({ query, onQueryChange, onSelect, onClose, autoFocus }: {
  query: string;
  onQueryChange: (q: string) => void;
  onSelect: (value: string) => void;
  onClose: () => void;
  autoFocus?: boolean;
}) {
  return (
    <CommandPalette query={query} onQueryChange={onQueryChange} onSelect={onSelect} onClose={onClose}>
      <CommandInput autoFocus={autoFocus} />
      <CommandList>
        <CommandEmpty />
        <CommandGroup label="Subjects">
          {paletteSubjects
            .filter((it) => matches(`${it.label} ${it.value}`, query))
            .map((it) => (
              <CommandItem key={it.value} value={it.value} icon={it.icon} meta={it.meta}>
                {it.label}
              </CommandItem>
            ))}
        </CommandGroup>
        <CommandGroup label="Commands">
          {paletteCommands
            .filter((cmd) => matches(cmd, query))
            .map((cmd) => (
              <CommandCliItem key={cmd} value={`cmd:${cmd}`}>
                {cmd}
              </CommandCliItem>
            ))}
        </CommandGroup>
      </CommandList>
      <CommandFooter />
    </CommandPalette>
  );
}

function MapDemo() {
  const [selected, setSelected] = useState('map-pack');
  const sel = features.find((f) => f.id === selected)!;
  const fy = (i: number) => 24 + i * 52;
  const zy = (i: number) => 24 + i * 70;
  const [SX, FX, ZX, H, W, HT] = [16, 250, 510, 25, 700, 600];
  const surfaceY = (id: string) => {
    const rows = features.flatMap((f, i) => (f.surface === id ? [fy(i)] : []));
    // A surface with no features yet sits below the others.
    if (rows.length === 0) return fy(features.length) + surfaces.findIndex((s) => s.id === id) * 52;
    return (rows[0] + rows[rows.length - 1]) / 2;
  };
  const moduleY = (id: string) => zy(modules.findIndex((z) => z.id === id));
  const edges = features.flatMap((f, i) => {
    const hot = f.id === selected;
    return [
      { from: { x: SX + 190, y: surfaceY(f.surface) + H }, to: { x: FX, y: fy(i) + H }, hot },
      ...f.modules.map((z) => ({ from: { x: FX + 210, y: fy(i) + H }, to: { x: ZX, y: moduleY(z) + H }, hot })),
    ];
  });
  return (
    <div {...stylex.props(g.scrollX)}>
    <MapCanvas width={W} height={HT} xstyle={g.framed}>
      <MapLane x={SX} y={4}>Surfaces · {surfaces.length}</MapLane>
      <MapLane x={FX} y={4}>Features · {features.length}</MapLane>
      <MapLane x={ZX} y={4}>Modules · {modules.length}</MapLane>
      <MapEdges edges={edges} width={W} height={HT} />
      {surfaces.map((s) => (
        <MapNode key={s.id} kind="surface" title={s.title} subject={`surface:${s.id}`} x={SX} y={surfaceY(s.id)} width={190} dimmed={s.id !== sel.surface} />
      ))}
      {features.map((f, i) => (
        <MapNode key={f.id} kind="feature" title={f.title} subject={`feature:${f.id}`} critical={f.critical} x={FX} y={fy(i)} width={210} selected={f.id === selected} dimmed={f.id !== selected} onSelect={() => setSelected(f.id)} />
      ))}
      {modules.map((z, i) => (
        <MapNode key={z.id} kind="module" title={z.id} meta={z.paths[0]} critical={z.critical} x={ZX} y={zy(i)} width={150} dimmed={!sel.modules.includes(z.id)} />
      ))}
    </MapCanvas>
    </div>
  );
}

/** The gallery has two pages: every component, and the app map parts (`?page=app-map`). A link keeps the theme. */
const pageHref = (page: string | null, theme: Theme) => {
  const q = new URLSearchParams();
  if (page) q.set('page', page);
  if (theme === 'light') q.set('theme', 'light');
  return `${location.pathname}${q.size ? `?${q}` : ''}`;
};

function Gallery() {
  const [theme, setTheme] = useState<Theme>(() =>
    new URLSearchParams(location.search).get('theme') === 'light' ? 'light' : 'dark',
  );
  const page = new URLSearchParams(location.search).get('page');
  const [mode, setMode] = useState<Mode>('eng');
  const [branch, setBranch] = useState('main');
  const [tab, setTab] = useState('surface');
  const [selectedRow, setSelectedRow] = useState<string | null>('map-pack');
  const [listPick, setListPick] = useState('cli');
  const [query, setQuery] = useState('map');
  const [picked, setPicked] = useState<string | null>(null);
  const [modal, setModal] = useState<'confirm' | 'inspect' | 'palette' | null>(null);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [answer, setAnswer] = useState<string | undefined>(d6.suggested);
  const [appsPicked, setAppsPicked] = useState<string[]>(['cli', 'agent']);
  const [takeToAgent, setTakeToAgent] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModal('palette');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const themeButton = (
    <Button size="sm" variant="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      {theme === 'dark' ? 'light' : 'dark'} theme
    </Button>
  );
  // The app map pages: the parts page, and one page for each example, where the map fills the screen under the bar.
  if (page === 'app-map') {
    const example = new URLSearchParams(location.search).get('example');
    return (
      <ThemeRoot theme={theme} xstyle={g.page}>
        {example ? (
          <AppMapExample slug={example} home={pageHref(null, theme)} theme={theme} actions={themeButton} />
        ) : (
          <>
            <AppBar>
              <Wordmark />
              <Breadcrumb items={[{ label: 'Components', href: pageHref(null, theme) }, { label: 'App map' }]} />
              <AppBarSpacer />
              {themeButton}
            </AppBar>
            <main {...stylex.props(g.main)}>
              <AppMapPage theme={theme} />
            </main>
          </>
        )}
      </ThemeRoot>
    );
  }

  return (
    <ThemeRoot theme={theme} xstyle={g.page}>
      <AppBar>
        <Wordmark />
        <RepoCrumb repo="atralice/appmap" branch={<BranchSwitcher current={branch} branches={galleryBranches} onSelect={setBranch} />} sha="776235d" />
        <AppBarSpacer />
        <SearchTrigger onClick={() => setModal('palette')} />
        <ModeSwitch value={mode} onChange={setMode} />
        <SyncStatus>synced 4m ago</SyncStatus>
        {themeButton}
      </AppBar>

      <main {...stylex.props(g.main)}>
        <Label>@appmap/ui · gallery</Label>
        <Text as="h1" variant="display" xstyle={g.headline}>
          Every component, on AppMap's own map.
        </Text>
        <nav aria-label="Components" {...stylex.props(g.nav)}>
          {SECTIONS.map((name) => (
            <a key={name} href={`#${slug(name)}`} {...stylex.props(g.navLink)}>
              <Tag>{name}</Tag>
            </a>
          ))}
        </nav>

        <Section name="Button" note="primary · secondary · ghost · md (28px) and sm (24px) · shortcut · link">
          <Button variant="primary">Confirm decision</Button>
          <Button>Reject</Button>
          <Button variant="ghost">Open YAML</Button>
          <Button shortcut="P">Copy pack</Button>
          <Button disabled>Disabled</Button>
          <LinkButton href="#" variant="ghost">← Back to repos</LinkButton>
          <span {...stylex.props(g.break)} />
          <Button variant="primary" size="sm">Confirm decision</Button>
          <Button size="sm">Reject</Button>
          <Button variant="ghost" size="sm">Open YAML</Button>
          <Button size="sm" shortcut="P">Copy pack</Button>
          <Button size="sm" disabled>Disabled</Button>
          <LinkButton href="#" variant="ghost" size="sm">← Back to repos</LinkButton>
        </Section>

        <Section name="CopyButton" note="primary · secondary · ghost at md and sm · same height per size · Copied for 1.5s">
          <CopyButton text={editPrompt} label="Copy prompt" variant="primary" />
          <CopyButton text={editPrompt} label="Copy prompt" />
          <CopyButton text={editPrompt} label="Copy prompt" variant="ghost" />
          <span {...stylex.props(g.break)} />
          <CopyButton text={editPrompt} label="Copy prompt" variant="primary" size="sm" />
          <CopyButton text={editPrompt} label="Copy prompt" size="sm" />
          <CopyButton text={editPrompt} label="Copy prompt" variant="ghost" size="sm" />
        </Section>

        <Section name="Field · TextInput · Select" note="label above · hint or error below · input wells in raised">
          <div {...stylex.props(g.formGrid)}>
            <Field label="Title" hint="What people call it">{(p) => <TextInput {...p} defaultValue="Map pack" />}</Field>
            <Field label="Reach" error="Missing reach is a warning">{(p) => <TextInput {...p} placeholder="How a user gets there" />}</Field>
            <Field label="What">{(p) => <TextArea {...p} defaultValue="Prints a compact context pack for one subject, sized for an agent's prompt." />}</Field>
            <Field label="Control">
              {(p) => (
                <Select
                  {...p}
                  defaultValue="stakeholder"
                  options={[
                    { value: 'none', label: 'Not critical: the developer decides' },
                    { value: 'stakeholder', label: 'Critical: the stakeholder decides' },
                    { value: 'developer', label: 'Critical: the developer decides' },
                    { value: 'off-limits', label: 'Off limits to agents' },
                  ]}
                />
              )}
            </Field>
          </div>
        </Section>

        <Section name="Checkbox · ChoiceGroup" note="answer a decision · ↑/↓ moves the choice">
          <div {...stylex.props(g.formGrid)}>
            <div {...stylex.props(g.stack)}>
              <CheckboxGroup legend="Appears in" options={apps.map((a) => ({ value: a.id, label: a.title }))} value={appsPicked} onChange={setAppsPicked} />
              <Checkbox label="Take D-6 to an agent" checked={takeToAgent} onChange={() => setTakeToAgent(!takeToAgent)} />
              <Checkbox label="Disabled" disabled />
            </div>
            <div {...stylex.props(g.stack)}>
              <Text variant="small" tone="muted">{d6.id} · {d6.question}</Text>
              <ChoiceGroup
                aria-label={`Answer ${d6.id}`}
                value={answer}
                onChange={setAnswer}
                options={d6.options.map((o) => ({ ...o, meta: o.value === d6.suggested ? 'suggested by Claude' : undefined }))}
              />
            </div>
          </div>
        </Section>

        <Section name="ModeSwitch · Tabs">
          <ModeSwitch value={mode} onChange={setMode} />
          <Tabs
            xstyle={g.full}
            value={tab}
            onChange={setTab}
            items={[
              { id: 'surface', label: 'by surface' },
              { id: 'module', label: 'by module' },
              { id: 'owner', label: 'by owner', count: 1 },
              { id: 'decisions', label: 'Decisions', count: 3 },
            ]}
          />
        </Section>

        <Section name="Page · PageHeader · Breadcrumb · NavTabs" note="every repo page: <main>, h1, intro, crumbs, nav">
          <div {...stylex.props(g.full, g.framed)}>
            <NavTabs
              aria-label="Repo"
              current="decisions"
              xstyle={g.navTabs}
              items={[
                { id: 'home', label: 'Overview', href: '#page-pageheader-breadcrumb-navtabs' },
                { id: 'map', label: 'Map', href: '#page-pageheader-breadcrumb-navtabs' },
                { id: 'implementation', label: 'Implementation', href: '#page-pageheader-breadcrumb-navtabs' },
                { id: 'decisions', label: 'Decisions', href: '#page-pageheader-breadcrumb-navtabs', count: 4 },
                { id: 'control', label: 'Control', href: '#page-pageheader-breadcrumb-navtabs' },
              ]}
            />
            <Page width="narrow" xstyle={g.pageDemo}>
              <PageHeader
                crumbs={<Breadcrumb items={[{ label: 'Overview', href: '#' }, { label: 'CLI', href: '#' }, { label: 'Map pack' }]} />}
                title="Decisions"
                description="12 answered, 4 open. A new answer never edits an old one: it replaces it, and the old one stays in the history."
                actions={<CopyButton text={editPrompt} label="Copy prompt" size="sm" />}
              />
            </Page>
          </div>
        </Section>

        <Section name="Person · Avatar · AvatarStack" note="people[] by name · an agent is a dashed square: it proposes, never decides">
          {people.map((p) => (
            <Person key={p.id} person={p} showRole />
          ))}
          <span {...stylex.props(g.gap)} />
          {(['sm', 'md', 'lg'] as const).map((size) => (
            <span key={size} {...stylex.props(g.avatarRow)}>
              <Avatar name="Antonio Tralice" size={size} />
              <Avatar name="Claude" agent size={size} />
              <AvatarStack people={[...people, { name: 'Maria Rossi' }, { name: 'Lu Chen' }]} max={3} size={size} />
            </span>
          ))}
          <Person person={people[0]} size="lg" />
        </Section>

        <Section name="SubjectId · Tag · CritBadge">
          <SubjectId subject="feature:map-pack" />
          <SubjectId subject="module:map-files" href="#" />
          <SubjectId subject="decision:module-not-region" />
          <SubjectId subject="global" />
          <Tag>cli</Tag>
          <Tag tone="accent">selected</Tag>
          <Tag tone="pending">awaiting owner</Tag>
          <Tag tone="confirmed">confirmed</Tag>
          <Tag tone="crit">blocking merge</Tag>
          <CritBadge>CRIT</CritBadge>
          <CritBadge>4</CritBadge>
        </Section>

        <Section name="CriticalMark" note="a mark from control.yaml, not a level · ▲ carries the meaning; colour confirms it">
          <CriticalMark />
          <CriticalMark hideLabel />
        </Section>

        <Section name="OwnerList · BusFactor · Coverage" note="owners as people · no owner is a normal state, never crit">
          <OwnerList people={ownersOf(['antonio'])} showRoles />
          <OwnerList people={people} />
          <OwnerList people={[]} />
          <BusFactor count={1} risk />
          <BusFactor count={2} />
          <BusFactor count={5} />
          <Coverage explained={0} touched={1} total={1} low />
          <Coverage explained={2} touched={4} total={5} suffix="explained" />
          <Coverage explained={0} touched={0} total={0} />
        </Section>

        <Section name="Readout · ReadoutStrip">
          <ReadoutStrip xstyle={g.full}>
            <Readout label="Features" value={features.length} unit={`across ${surfaces.length} surfaces`} description={`${criticalFeatures} marked critical`} segments={[{ value: criticalFeatures, tone: 'crit', label: `${criticalFeatures} critical` }, { value: features.length - criticalFeatures, label: `${features.length - criticalFeatures} other` }]} />
            <Readout label="Owned" value={ownedParts} unit={`/ ${subjectCount}`} description={`${unownedModules} modules have no owner yet`} segments={[{ value: ownedParts, tone: 'confirmed' }, { value: subjectCount - ownedParts }]} />
            <Readout label="Bus factor" value={busFactor ?? '—'} unit={busFactor === null ? undefined : 'min'} tone={busFactor !== null && busFactor <= 1 ? 'crit' : undefined} description={busFactor === null ? 'Nothing marked critical yet' : `${features.filter(atRisk).length} critical features have one owner or none`} segments={[{ value: 1, tone: busFactor !== null && busFactor <= 1 ? 'crit' : 'confirmed' }]} />
            <Readout label="Pack · median" value="2.1k" unit="tok" description="per feature · 8k budget" segments={[{ value: 21, tone: 'accent' }, { value: 79 }]} />
          </ReadoutStrip>
        </Section>

        <Section name="ChangePulse · Sparkline" note="commits per module · Sep 12–25, from git history">
          <ChangePulse rows={pulse} axis={pulseAxis} />
          <div {...stylex.props(g.stack)}>
            <PulseLegend />
            <Sparkline values={[0, 1, 0, 2, 5, 3, 0]} />
          </div>
        </Section>

        <Section name="TrendChart · ActivityCalendar" note="map counts at each map change · commits per day; illustrative">
          <div {...stylex.props(g.stack)}>
            {trends.map((t) => (
              <TrendChart key={t.label} label={t.label} points={t.points} style={{ width: 200 }} />
            ))}
          </div>
          <ActivityCalendar days={activity} xstyle={g.full} />
        </Section>

        <Section name="Panel · DataTable" note="grouped by surface, click a row">
          <Panel xstyle={g.full}>
            <PanelHeader
              title="Features"
              meta={features.length}
              actions={<Tabs bare value={tab} onChange={setTab} items={[{ id: 'surface', label: 'by surface' }, { id: 'module', label: 'by module' }]} />}
            />
            <div {...stylex.props(g.scrollX)}>
            <DataTable
              caption="Features"
              columns={columns}
              rows={features}
              getRowKey={(f) => f.id}
              getGroup={(f) => `surface:${f.surface}`}
              selectedKey={selectedRow}
              onRowClick={(f) => setSelectedRow(f.id)}
              isRowAtRisk={atRisk}
              xstyle={g.tableMin}
            />
            </div>
          </Panel>
        </Section>

        <Section name="DecisionGate" note="v4 states: open · proposed · answered, and superseded for an older decision in a chain">
          <Panel xstyle={g.w440}>
            <PanelHeader title="Decision queue" actions={<Tag tone="pending">2 waiting</Tag>} />
            <DecisionList>
              <DecisionGate
                title="Store explained-coverage in Postgres"
                status="proposed"
                blocking
                flags={['data', 'irreversible']}
                byline="proposed by codex · PR #14"
                rejected="keep coverage in .map/ YAML"
                why="A person must answer before #14 merges."
                actions={<><Button size="sm" variant="primary">Confirm</Button><Button size="sm">Reject</Button></>}
              />
              <DecisionGate title="Estimate tickets in predicted tokens, not points" status="open" flags={['money']} subject="global" byline="asked by claude-code · 2d" />
              <DecisionGate title="“Module” as the term for technical components" status="answered" subject="decision:module-not-region" byline="answered by Antonio · Sep 21" />
              <DecisionGate title="Flow as the primary product object" status="superseded" subject="decision:schema-v1-flow" byline="Sep 18" />
            </DecisionList>
          </Panel>
        </Section>

        <Section name="PackBudget · CodeBlock · KeyValue">
          <PackBudget xstyle={g.w380} command="map pack feature:map-pack" budget={8000} segments={packSegments} />
          <PackBudget xstyle={g.w380} budget={2000} segments={packSegments} />
          <Panel xstyle={g.w380}>
            <PanelBody>
              <KeyValue
                items={[
                  { term: 'surface', value: <SubjectId subject={`surface:${mapPack.surface}`} /> },
                  { term: 'reach', value: mapPack.reach },
                  { term: 'modules', value: <>{mapPack.modules.map((z) => <Tag key={z}>{z}</Tag>)}</> },
                  { term: 'owners', value: <OwnerList people={ownersOf(mapPack.owners)} /> },
                  { term: 'module:core owners', value: <OwnerList people={ownersOf(modules.find((z) => z.id === 'core')!.owners)} /> },
                ]}
              />
            </PanelBody>
          </Panel>
          <CodeBlock prompt={null}>{'id: map-pack\nsurface: cli\ntitle: Map Pack\nreach: Run `map pack`, or `map pack <id>`.\nentry: [packages/core/src/packer.ts]\nmodules: [cli, core]\nowners: [antonio]'}</CodeBlock>
        </Section>

        <Section name="List · Callout · Disclosure · TextLink" note="sidebar rows · warnings and errors · optional detail">
          <Panel xstyle={g.w380}>
            <PanelHeader title="Surfaces" meta={surfaces.length} />
            <PanelBody>
              <List>
                {surfaces.map((s) => (
                  <ListItem
                    key={s.id}
                    title={s.title}
                    sub={<SubjectId subject={`surface:${s.id}`} />}
                    meta={features.some((f) => f.surface === s.id && f.critical) ? <CriticalMark hideLabel /> : undefined}
                    selected={listPick === s.id}
                    onClick={() => setListPick(s.id)}
                  />
                ))}
                <ListItem title="atralice/appmap" href="#" meta={<Text variant="small" tone="faint">no .map/</Text>} />
              </List>
            </PanelBody>
          </Panel>
          <div {...stylex.props(g.w380)}>
            <Callout tone="pending" title="Validation warnings">
              <InlineCode>features/map-pack.yaml</InlineCode>: unknown module <InlineCode>cli-core</InlineCode>
            </Callout>
            <Callout tone="crit" title="Configuration error" xstyle={g.stackGap}>
              GITHUB_APP_ID is not set.
            </Callout>
            <Callout title="After pushing your map" xstyle={g.stackGap}>
              <TextLink href="#">Refresh this page</TextLink> to see it.
            </Callout>
            <Disclosure summary="Detailed steps" xstyle={g.stackGap}>
              <CodeBlock prompt={null}>{'npx @appmap/cli init\nnpx @appmap/cli validate'}</CodeBlock>
            </Disclosure>
          </div>
        </Section>

        <Section name="Map" note="MapCanvas · MapLane · MapEdges · MapNode — click a feature">
          <MapDemo />
        </Section>

        <Section name="App map" note="the building pieces of the app map, as the sheets of the brief · click a node in sheet 6">
          <AppMapSheets />
        </Section>

        <Section name="App map · parts" note="its own page: the smallest parts with switches, then flows, zones and a whole app in the real map">
          <TextLink href={pageHref('app-map', theme)}>Open the app map parts →</TextLink>
        </Section>

        <Section name="CommandPalette" note="type, ↑/↓, Enter">
          <Palette query={query} onQueryChange={setQuery} onSelect={setPicked} onClose={() => setQuery('')} />
          {picked && (
            <Text variant="small" tone="muted">
              selected: <SubjectId subject={picked} />
            </Text>
          )}
        </Section>

        <Section name="Modal" note="native dialog · Esc, backdrop and × close · focus returns to the trigger">
          <Button variant="primary" onClick={() => setModal('confirm')}>Confirm decision…</Button>
          <Button onClick={() => setModal('inspect')}>Inspect feature:map-pack</Button>
          <Button variant="ghost" shortcut="⌘K" onClick={() => setModal('palette')}>Command palette</Button>
          <Modal open={modal === 'confirm'} onClose={() => setModal(null)} size="sm">
            <ModalHeader>
              <ModalTitle>Confirm this decision?</ModalTitle>
              <ModalDescription>It is recorded in .map/decisions/ and unblocks PR #14.</ModalDescription>
            </ModalHeader>
            <ModalBody>
              <KeyValue
                items={[
                  { term: 'chosen', value: 'Store explained-coverage in Postgres' },
                  { term: 'rejected', value: <Text tone="faint"><s>keep coverage in .map/ YAML</s></Text> },
                  { term: 'flags', value: <><Tag>data</Tag><Tag>irreversible</Tag></> },
                  { term: 'proposed_by', value: <Text variant="data">codex</Text> },
                ]}
              />
            </ModalBody>
            <ModalFooter>
              <Button onClick={() => setModal(null)}>Cancel</Button>
              <Button variant="primary" onClick={() => setModal(null)}>Confirm</Button>
            </ModalFooter>
          </Modal>
          <Modal open={modal === 'inspect'} onClose={() => setModal(null)} size="lg">
            <ModalHeader>
              <ModalTitle>Map Pack</ModalTitle>
              <ModalDescription>Prints a short slice of one part or module for an agent. With no target, it lists all parts and modules.</ModalDescription>
            </ModalHeader>
            <ModalBody>
              <div {...stylex.props(g.twoCol)}>
                <KeyValue
                  items={[
                    { term: 'subject', value: <SubjectId subject="feature:map-pack" /> },
                    { term: 'reach', value: mapPack.reach },
                    { term: 'control', value: <CriticalMark /> },
                    { term: 'owners', value: <OwnerList people={[antonio]} showRoles /> },
                    { term: 'modules', value: <>{mapPack.modules.map((z) => <Tag key={z}>{z}</Tag>)}</> },
                  ]}
                />
                <PackBudget command="map pack feature:map-pack" budget={8000} segments={packSegments} />
              </div>
            </ModalBody>
          </Modal>
          <BareModal open={modal === 'palette'} onClose={() => setModal(null)} aria-label="Command palette">
            <Palette
              query={paletteQuery}
              onQueryChange={setPaletteQuery}
              onSelect={(value) => { setPicked(value); setModal(null); }}
              onClose={() => setModal(null)}
              autoFocus
            />
          </BareModal>
        </Section>

        <Section name="Tooltip" note="hover (400ms) or focus · Esc dismisses · flips at the edge">
          <Tooltip content="Copy the map pack command" shortcut="P">
            <Button size="sm">Copy pack</Button>
          </Tooltip>
          <Tooltip content="Only one person can own this critical feature" placement="bottom">
            <span tabIndex={0} {...stylex.props(g.focusable, shared.focusRing)}><BusFactor count={1} risk /></span>
          </Tooltip>
          <Tooltip content="Marked critical in control.yaml" placement="right">
            <span tabIndex={0} {...stylex.props(g.focusable, shared.focusRing)}><CriticalMark hideLabel /></span>
          </Tooltip>
          <Tooltip content="Confirming records the decision and unblocks the merge. Rejecting records it too.">
            <Button variant="primary" size="sm">Confirm</Button>
          </Tooltip>
          <Text variant="small" tone="faint">Column heads “Bus” and “Explained” in the table above have tooltips too.</Text>
        </Section>

        <Section name="AppBar pieces">
          <RepoCrumb repo="appmap" branch={<BranchSwitcher current={branch} branches={galleryBranches} onSelect={setBranch} />} />
          <SyncStatus>synced 4m ago</SyncStatus>
          <SyncStatus state="syncing">syncing…</SyncStatus>
          <SyncStatus state="error">sync failed · retry</SyncStatus>
        </Section>
      </main>
    </ThemeRoot>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Gallery />
  </StrictMode>,
);
