import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/styles/index.css';
import {
  AppBar,
  AppBarSpacer,
  BusFactor,
  Button,
  CellTitle,
  ChangePulse,
  CodeBlock,
  CommandPalette,
  Coverage,
  CritBadge,
  Criticality,
  DataTable,
  DecisionGate,
  KeyValue,
  Label,
  MapCanvas,
  MapEdges,
  MapLane,
  MapNode,
  Modal,
  Tooltip,
  ModeSwitch,
  Owner,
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
  StatusGlyph,
  SubjectId,
  SyncStatus,
  Tabs,
  Tag,
  ThemeRoot,
  type Column,
  type CommandGroup,
  type Mode,
  type Theme,
  Wordmark,
} from '../src/index.js';
import { features, packSegments, pulse, pulseAxis, type FeatureRow } from './data.js';

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function Section({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return (
    <section id={slug(name)} style={{ padding: '28px 0', borderTop: '1px solid var(--line)', scrollMarginTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{name}</h2>
        {note && <span className="am-faint am-small">{note}</span>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 20 }}>{children}</div>
    </section>
  );
}

/** Keep in sync with the <Section name> values below; drives the jump links. */
const SECTIONS = [
  'Button',
  'ModeSwitch · Tabs',
  'SubjectId · Tag · CritBadge',
  'StatusGlyph · Criticality',
  'Owner · BusFactor · Coverage',
  'Readout · ReadoutStrip',
  'ChangePulse · Sparkline',
  'Panel · DataTable',
  'DecisionGate',
  'PackBudget · CodeBlock · KeyValue',
  'Map',
  'CommandPalette',
  'Modal',
  'Tooltip',
  'AppBar pieces',
];

const helpStyle = { borderBottom: '1px dotted var(--ink-faint)', cursor: 'help' } as const;

const columns: Column<FeatureRow>[] = [
  { key: 'feature', header: 'Feature', render: (f) => <CellTitle title={f.title} sub={<SubjectId subject={`feature:${f.id}`} />} /> },
  { key: 'status', header: 'Status', render: (f) => <StatusGlyph status={f.status} /> },
  { key: 'crit', header: 'Criticality', render: (f) => <Criticality level={f.criticality} /> },
  { key: 'owner', header: 'Owner', render: (f) => <Owner login={f.owner} /> },
  { key: 'bus', header: <Tooltip content="People able to own it: owners + backups"><span tabIndex={0} style={helpStyle}>Bus</span></Tooltip>, render: (f) => <BusFactor count={1 + f.backups} risk={f.criticality === 'critical' && f.backups === 0} /> },
  { key: 'cov', header: <Tooltip content="People who recorded map explain, of those expected"><span tabIndex={0} style={helpStyle}>Explained</span></Tooltip>, render: (f) => <Coverage explained={f.explained} touched={f.touched} total={f.total} low={f.criticality === 'critical' && f.explained < f.total} /> },
  { key: 'week', header: '7d', align: 'end', render: (f) => <Sparkline values={f.week} /> },
];

const commandGroups: CommandGroup[] = [
  {
    label: 'Subjects',
    items: [
      ...features.map((f) => ({ id: `feature:${f.id}`, label: f.title, icon: '◆', meta: <SubjectId subject={`feature:${f.id}`} />, keywords: f.id })),
      { id: 'zone:map-files', label: 'map-files', icon: '▭', meta: 'zone · .map/**' },
      { id: 'zone:cli', label: 'cli', icon: '▭', meta: 'zone · cli/**' },
    ],
  },
  {
    label: 'Commands',
    items: [
      { id: 'cmd:pack', label: 'map pack feature:map-pack', icon: '$', hint: 'copy', mono: true },
      { id: 'cmd:whoowns', label: 'map whoowns zone:map-files', icon: '$', hint: 'copy', mono: true },
      { id: 'cmd:validate', label: 'map validate', icon: '$', hint: 'copy', mono: true },
    ],
  },
];

function MapDemo() {
  const [selected, setSelected] = useState('map-pack');
  const sel = features.find((f) => f.id === selected)!;
  const surfaces = [
    { id: 'cli', title: 'CLI', y: 40 },
    { id: 'map-authoring', title: 'Map Authoring', y: 150 },
    { id: 'control', title: 'Control', y: 250 },
    { id: 'integrations', title: 'Integrations', y: 320 },
  ];
  const zones = [
    { id: 'cli', kind: 'package', crit: true, y: 60 },
    { id: 'map-files', kind: 'package', crit: true, y: 150 },
    { id: 'docs', kind: 'package', crit: false, y: 240 },
    { id: 'github', kind: '3p', crit: false, y: 320 },
  ];
  const fy = (i: number) => 24 + i * 52;
  const [SX, FX, ZX, H] = [16, 250, 510, 25];
  const edges = features.flatMap((f, i) => {
    const s = surfaces.find((x) => x.id === f.surface)!;
    const hot = f.id === selected;
    return [
      { from: { x: SX + 190, y: s.y + H }, to: { x: FX, y: fy(i) + H }, hot },
      ...f.zones.map((z) => ({ from: { x: FX + 210, y: fy(i) + H }, to: { x: ZX, y: zones.find((x) => x.id === z)!.y + H }, hot })),
    ];
  });
  return (
    <div style={{ maxWidth: '100%', overflowX: 'auto' }}>
    <MapCanvas width={700} height={420} style={{ border: '1px solid var(--line)', borderRadius: 6 }}>
      <MapLane x={SX} y={4}>Surfaces · 4</MapLane>
      <MapLane x={FX} y={4}>Features · 7</MapLane>
      <MapLane x={ZX} y={4}>Zones · 4</MapLane>
      <MapEdges edges={edges} width={700} height={420} />
      {surfaces.map((s) => (
        <MapNode key={s.id} kind="surface" title={s.title} subject={`surface:${s.id}`} status={s.id === 'integrations' ? 'planned' : 'active'} x={SX} y={s.y} width={190} dimmed={s.id !== sel.surface} />
      ))}
      {features.map((f, i) => (
        <MapNode key={f.id} kind="feature" title={f.title} subject={`feature:${f.id}`} status={f.status} criticality={f.criticality} x={FX} y={fy(i)} width={210} selected={f.id === selected} dimmed={f.id !== selected} onSelect={() => setSelected(f.id)} />
      ))}
      {zones.map((z) => (
        <MapNode key={z.id} kind="zone" title={z.id} meta={z.kind} criticality={z.crit ? 'critical' : undefined} x={ZX} y={z.y} width={150} dimmed={!sel.zones.includes(z.id)} />
      ))}
    </MapCanvas>
    </div>
  );
}

function Gallery() {
  const [theme, setTheme] = useState<Theme>(() =>
    new URLSearchParams(location.search).get('theme') === 'light' ? 'light' : 'dark',
  );
  const [mode, setMode] = useState<Mode>('eng');
  const [tab, setTab] = useState('surface');
  const [selectedRow, setSelectedRow] = useState<string | null>('map-pack');
  const [query, setQuery] = useState('map');
  const [picked, setPicked] = useState<string | null>(null);
  const [modal, setModal] = useState<'confirm' | 'inspect' | 'palette' | null>(null);
  const [paletteQuery, setPaletteQuery] = useState('');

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

  return (
    <ThemeRoot theme={theme} style={{ minHeight: '100vh' }}>
      <AppBar>
        <Wordmark />
        <RepoCrumb repo="atralice/appmap" branch="main" sha="776235d" />
        <AppBarSpacer />
        <SearchTrigger onClick={() => setModal('palette')} />
        <ModeSwitch value={mode} onChange={setMode} />
        <SyncStatus>synced 4m ago</SyncStatus>
        <Button size="sm" variant="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          {theme === 'dark' ? 'light' : 'dark'} theme
        </Button>
      </AppBar>

      <main style={{ maxWidth: 1120, margin: '0 auto', padding: '32px 24px 64px' }}>
        <Label>@appmap/ui · gallery</Label>
        <h1 style={{ margin: '8px 0 24px', fontSize: 34, lineHeight: '40px', fontWeight: 600, letterSpacing: '-0.025em' }}>
          Every component, on AppMap's own map.
        </h1>
        <nav aria-label="Components" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 8px', marginBottom: 8 }}>
          {SECTIONS.map((name) => (
            <a key={name} href={`#${slug(name)}`} className="am-tag" style={{ textDecoration: 'none' }}>
              {name}
            </a>
          ))}
        </nav>

        <Section name="Button" note="primary · secondary · ghost · sm · shortcut">
          <Button variant="primary">Confirm decision</Button>
          <Button>Reject</Button>
          <Button variant="ghost">Open YAML</Button>
          <Button size="sm" shortcut="P">Copy pack</Button>
          <Button disabled>Disabled</Button>
        </Section>

        <Section name="ModeSwitch · Tabs">
          <ModeSwitch value={mode} onChange={setMode} />
          <Tabs
            style={{ width: '100%' }}
            value={tab}
            onChange={setTab}
            items={[
              { id: 'surface', label: 'by surface' },
              { id: 'zone', label: 'by zone' },
              { id: 'owner', label: 'by owner', count: 1 },
              { id: 'decisions', label: 'Decisions', count: 3 },
            ]}
          />
        </Section>

        <Section name="SubjectId · Tag · CritBadge">
          <SubjectId subject="feature:map-pack" />
          <SubjectId subject="zone:map-files" href="#" />
          <SubjectId subject="decision:zone-not-region" />
          <SubjectId subject="workspace" />
          <Tag>cli</Tag>
          <Tag tone="accent">selected</Tag>
          <Tag tone="pending">awaiting owner</Tag>
          <Tag tone="confirmed">confirmed</Tag>
          <Tag tone="crit">blocking merge</Tag>
          <CritBadge>CRIT</CritBadge>
          <CritBadge>4</CritBadge>
        </Section>

        <Section name="StatusGlyph · Criticality" note="shape carries the meaning; colour confirms it">
          {(['candidate', 'building', 'shipped', 'deprecated', 'active', 'planned'] as const).map((s) => (
            <StatusGlyph key={s} status={s} />
          ))}
          <span style={{ width: 24 }} />
          {(['critical', 'standard', 'experimental'] as const).map((l) => (
            <Criticality key={l} level={l} />
          ))}
        </Section>

        <Section name="Owner · BusFactor · Coverage">
          <Owner login="atralice" />
          <Owner login="maria-rossi" />
          <Owner />
          <BusFactor count={1} risk />
          <BusFactor count={2} />
          <BusFactor count={5} />
          <Coverage explained={0} touched={1} total={1} low />
          <Coverage explained={2} touched={4} total={5} suffix="explained" />
          <Coverage explained={0} touched={0} total={0} />
        </Section>

        <Section name="Readout · ReadoutStrip">
          <ReadoutStrip style={{ width: '100%' }}>
            <Readout label="Features" value={7} unit="across 4 surfaces" description="1 shipped · 3 building · 3 candidate" segments={[{ value: 1, tone: 'confirmed', label: '1 shipped' }, { value: 3, tone: 'pending', label: '3 building' }, { value: 3, label: '3 candidate' }]} />
            <Readout label="Owned" value={15} unit="/ 15" description="Every subject has an owner" segments={[{ value: 1, tone: 'confirmed' }]} />
            <Readout label="Bus factor" value={1} unit="min" tone="crit" description="15 of 15 have no backup" segments={[{ value: 1, tone: 'crit' }]} />
            <Readout label="Pack · median" value="2.1k" unit="tok" description="per feature · 8k budget" segments={[{ value: 21, tone: 'accent' }, { value: 79 }]} />
          </ReadoutStrip>
        </Section>

        <Section name="ChangePulse · Sparkline" note="commits per zone · Sep 12–25, from git history">
          <ChangePulse rows={pulse} axis={pulseAxis} />
          <div style={{ display: 'grid', gap: 12 }}>
            <PulseLegend />
            <Sparkline values={[0, 1, 0, 2, 5, 3, 0]} />
          </div>
        </Section>

        <Section name="Panel · DataTable" note="grouped by surface, click a row">
          <Panel style={{ width: '100%' }}>
            <PanelHeader
              title="Features"
              meta={features.length}
              actions={<Tabs bare value={tab} onChange={setTab} items={[{ id: 'surface', label: 'by surface' }, { id: 'zone', label: 'by zone' }]} />}
            />
            <div style={{ overflowX: 'auto' }}>
            <DataTable
              caption="Features"
              columns={columns}
              rows={features}
              getRowKey={(f) => f.id}
              getGroup={(f) => `surface:${f.surface} · ${f.surfaceStatus}`}
              selectedKey={selectedRow}
              onRowClick={(f) => setSelectedRow(f.id)}
              isRowAtRisk={(f) => f.criticality === 'critical' && f.backups === 0}
              style={{ minWidth: 820 }}
            />
            </div>
          </Panel>
        </Section>

        <Section name="DecisionGate">
          <Panel style={{ width: 440 }}>
            <PanelHeader title="Decision queue" actions={<Tag tone="pending">2 waiting</Tag>} />
            <DecisionGate
              title="Store explained-coverage in Postgres"
              status="inferred"
              blocking
              flags={['data', 'irreversible']}
              byline="proposed by codex · PR #14"
              rejected="keep coverage in .map/ YAML"
              why="Owner must confirm before #14 merges."
              actions={<><Button size="sm" variant="primary">Confirm</Button><Button size="sm">Reject</Button></>}
            />
            <DecisionGate title="Estimate tickets in predicted tokens, not points" status="inferred" flags={['money']} subject="workspace" byline="proposed by claude-code · 2d" />
            <DecisionGate title="“Zone” as the term for technical components" status="confirmed" subject="decision:zone-not-region" byline="Sep 21" />
            <DecisionGate title="Flow as the primary product object" status="superseded" subject="decision:schema-v1-flow" byline="Sep 18" />
          </Panel>
        </Section>

        <Section name="PackBudget · CodeBlock · KeyValue">
          <PackBudget style={{ width: 380 }} command="map pack feature:map-pack" budget={8000} segments={packSegments} />
          <PackBudget style={{ width: 380 }} budget={2000} segments={packSegments} />
          <Panel style={{ width: 380 }}>
            <PanelBody>
              <KeyValue
                items={[
                  { term: 'surface', value: <SubjectId subject="surface:cli" /> },
                  { term: 'zones', value: <><Tag>cli</Tag><Tag>map-files</Tag></> },
                  { term: 'owners', value: <Owner login="atralice" /> },
                  { term: 'backup', value: <Owner missingLabel="none" /> },
                  { term: 'depends_on', value: <span className="am-faint am-mono">[]</span> },
                ]}
              />
            </PanelBody>
          </Panel>
          <CodeBlock prompt={null}>{'id: map-pack\nsurface: cli\nstatus: building'}</CodeBlock>
        </Section>

        <Section name="Map" note="MapCanvas · MapLane · MapEdges · MapNode — click a feature">
          <MapDemo />
        </Section>

        <Section name="CommandPalette" note="type, ↑/↓, Enter">
          <CommandPalette groups={commandGroups} query={query} onQueryChange={setQuery} onSelect={(it) => setPicked(it.id)} onClose={() => setQuery('')} autoFocus={false} />
          {picked && <span className="am-muted am-small">selected: <SubjectId subject={picked} /></span>}
        </Section>

        <Section name="Modal" note="native dialog · Esc, backdrop and × close · focus returns to the trigger">
          <Button variant="primary" onClick={() => setModal('confirm')}>Confirm decision…</Button>
          <Button onClick={() => setModal('inspect')}>Inspect feature:map-pack</Button>
          <Button variant="ghost" shortcut="⌘K" onClick={() => setModal('palette')}>Command palette</Button>
          <Modal
            open={modal === 'confirm'}
            onClose={() => setModal(null)}
            size="sm"
            title="Confirm this decision?"
            description="It is recorded in .map/decisions/ and unblocks PR #14."
            footer={<><Button onClick={() => setModal(null)}>Cancel</Button><Button variant="primary" onClick={() => setModal(null)}>Confirm</Button></>}
          >
            <KeyValue
              items={[
                { term: 'chosen', value: 'Store explained-coverage in Postgres' },
                { term: 'rejected', value: <s className="am-faint">keep coverage in .map/ YAML</s> },
                { term: 'flags', value: <><Tag>data</Tag><Tag>irreversible</Tag></> },
                { term: 'proposed_by', value: <span className="am-mono">codex</span> },
              ]}
            />
          </Modal>
          <Modal
            open={modal === 'inspect'}
            onClose={() => setModal(null)}
            size="lg"
            title="Map Pack"
            description="CLI command to pack context for a feature, surface, or zone into a token-budgeted slice."
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 24 }}>
              <KeyValue
                items={[
                  { term: 'subject', value: <SubjectId subject="feature:map-pack" /> },
                  { term: 'status', value: <StatusGlyph status="building" /> },
                  { term: 'criticality', value: <Criticality level="critical" /> },
                  { term: 'owners', value: <Owner login="atralice" /> },
                  { term: 'backup', value: <Owner missingLabel="none" /> },
                ]}
              />
              <PackBudget command="map pack feature:map-pack" budget={8000} segments={packSegments} />
            </div>
          </Modal>
          <Modal open={modal === 'palette'} onClose={() => setModal(null)} bare aria-label="Command palette">
            <CommandPalette
              groups={commandGroups}
              query={paletteQuery}
              onQueryChange={setPaletteQuery}
              onSelect={(it) => { setPicked(it.id); setModal(null); }}
              onClose={() => setModal(null)}
            />
          </Modal>
        </Section>

        <Section name="Tooltip" note="hover (400ms) or focus · Esc dismisses · flips at the edge">
          <Tooltip content="Copy the map pack command" shortcut="P">
            <Button size="sm">Copy pack</Button>
          </Tooltip>
          <Tooltip content="Only one person can own this critical feature" placement="bottom">
            <span tabIndex={0} style={{ display: 'inline-flex' }}><BusFactor count={1} risk /></span>
          </Tooltip>
          <Tooltip content="Building: in progress, not shipped" placement="right">
            <span tabIndex={0}><StatusGlyph status="building" hideLabel /></span>
          </Tooltip>
          <Tooltip content="Confirming records the decision and unblocks the merge. Rejecting records it too.">
            <Button variant="primary" size="sm">Confirm</Button>
          </Tooltip>
          <span className="am-faint am-small">Column heads “Bus” and “Explained” in the table above have tooltips too.</span>
        </Section>

        <Section name="AppBar pieces">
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
