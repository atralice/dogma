'use client';

import { useState, type ReactNode } from 'react';
import { packFeature, getWhoOwns } from '@/lib/actions';
import type { Surface, Feature, Zone, CriticalityEntry, OwnershipEntry } from '@appmap/core';
import {
  Button,
  Callout,
  CellTitle,
  CodeBlock,
  Criticality,
  DataTable,
  InlineCode,
  KeyValue,
  List,
  ListItem,
  Owner,
  Panel,
  PanelBody,
  PanelHeader,
  StatusGlyph,
  SubjectId,
  Tabs,
  Tag,
  Text,
  type Column,
  type KeyValueItem,
  type TabItem,
} from '@appmap/ui';

interface MapData {
  surfaces: Surface[];
  features: Feature[];
  zones: Zone[];
  ownership: OwnershipEntry[];
  criticality: CriticalityEntry[];
  /** `validate()` output. */
  warnings: string[];
}

type TabId = 'product' | 'implementation' | 'control';

type Selection =
  | { type: 'feature'; data: Feature }
  | { type: 'surface'; data: Surface }
  | { type: 'zone'; data: Zone }
  | { type: 'subject'; subject: string };

interface CopyResult {
  markdown: string;
  json: any;
}

const tabs: TabItem<TabId>[] = [
  { id: 'product', label: 'Product' },
  { id: 'implementation', label: 'Implementation' },
  { id: 'control', label: 'Control' },
];

function Owners({ logins }: { logins: string[] }) {
  return (
    <>
      {logins.map((login) => (
        <Owner key={login} login={login} />
      ))}
    </>
  );
}

function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section style={{ marginTop: '24px' }}>
      <Text as="h3" variant="heading" style={{ marginBottom: '12px' }}>{title}</Text>
      {children}
    </section>
  );
}

function CopyResultView({ title, copyLabel, result }: { title: string; copyLabel: string; result: CopyResult }) {
  return (
    <Section title={title}>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
        <Button size="sm" onClick={() => navigator.clipboard.writeText(result.markdown)}>
          {copyLabel}
        </Button>
        <Button size="sm" onClick={() => navigator.clipboard.writeText(JSON.stringify(result.json, null, 2))}>
          Copy JSON
        </Button>
      </div>
      <CodeBlock prompt={null} style={{ maxHeight: '400px' }}>{result.markdown}</CodeBlock>
    </Section>
  );
}

export default function MapView({ owner, repo, mapData }: { owner: string; repo: string; mapData: MapData }) {
  const [activeTab, setActiveTab] = useState<TabId>('product');
  const [selectedItem, setSelectedItem] = useState<Selection | null>(null);
  const [packResult, setPackResult] = useState<CopyResult | null>(null);
  const [whoOwnsResult, setWhoOwnsResult] = useState<CopyResult | null>(null);
  const [loading, setLoading] = useState(false);

  const select = (selection: Selection) => {
    setSelectedItem(selection);
    setPackResult(null);
    setWhoOwnsResult(null);
  };

  /** Selects, then loads a pack or ownership result for the selection. */
  const selectAndLoad = async (selection: Selection, load: () => Promise<CopyResult>, setResult: (r: CopyResult) => void) => {
    select(selection);
    setLoading(true);
    try {
      setResult(await load());
    } catch (error) {
      console.error(`Failed to load ${selection.type}:`, error);
    } finally {
      setLoading(false);
    }
  };

  const handleFeatureClick = (feature: Feature) =>
    selectAndLoad({ type: 'feature', data: feature }, () => packFeature(owner, repo, `feature:${feature.id}`), setPackResult);
  const handleSubjectClick = (subject: string) =>
    selectAndLoad({ type: 'subject', subject }, () => getWhoOwns(owner, repo, subject), setWhoOwnsResult);
  const handleSurfaceClick = (surface: Surface) => select({ type: 'surface', data: surface });
  const handleZoneClick = (zone: Zone) => select({ type: 'zone', data: zone });

  const getCriticality = (subject: string) => {
    return mapData.criticality.find(c => c.subject === subject);
  };

  const titleFor = (subject: string) => {
    const [type, id] = subject.split(':');
    const entity =
      type === 'feature' ? mapData.features.find(f => f.id === id)
      : type === 'surface' ? mapData.surfaces.find(s => s.id === id)
      : type === 'zone' ? mapData.zones.find(z => z.id === id)
      : undefined;
    return entity?.title || id;
  };

  const selectedSubject =
    selectedItem?.type === 'subject' ? selectedItem.subject
    : selectedItem ? `${selectedItem.type}:${selectedItem.data.id}`
    : null;

  const criticals = mapData.criticality.filter(c => c.level === 'critical');

  const featureColumns: Column<Feature>[] = [
    { key: 'feature', header: 'Feature', render: (f) => <CellTitle title={f.title} sub={<SubjectId subject={`feature:${f.id}`} />} /> },
    { key: 'status', header: 'Status', render: (f) => <StatusGlyph status={f.status} /> },
    {
      key: 'crit',
      header: 'Criticality',
      render: (f) => {
        const crit = getCriticality(`feature:${f.id}`);
        return crit ? <Criticality level={crit.level} /> : <Text variant="small" tone="faint">—</Text>;
      },
    },
    { key: 'owners', header: 'Owners', render: (f) => <span style={{ display: 'inline-flex', gap: '8px' }}><Owners logins={f.owners} /></span> },
  ];

  const zoneColumns: Column<Zone>[] = [
    { key: 'zone', header: 'Zone', render: (z) => <CellTitle title={z.title} sub={<SubjectId subject={`zone:${z.id}`} />} /> },
    { key: 'kind', header: 'Kind', render: (z) => <Tag>{z.kind}</Tag> },
    {
      key: 'paths',
      header: 'Paths',
      render: (z) => (
        <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px' }}>
          {z.paths?.map((path) => <InlineCode key={path}>{path}</InlineCode>)}
        </span>
      ),
    },
  ];

  const featureTable = (features: Feature[], caption: string) => (
    <Panel>
      <DataTable
        caption={caption}
        columns={featureColumns}
        rows={features}
        getRowKey={(f) => f.id}
        selectedKey={selectedItem?.type === 'feature' ? selectedItem.data.id : null}
        onRowClick={handleFeatureClick}
      />
    </Panel>
  );

  const renderSidebar = () => {
    if (activeTab === 'product') {
      return (
        <Panel>
          <PanelHeader title="Surfaces" meta={mapData.surfaces.length} />
          <PanelBody>
            <List aria-label="Surfaces">
              {mapData.surfaces.map(surface => (
                <ListItem
                  key={surface.id}
                  title={surface.title}
                  sub={<SubjectId subject={`surface:${surface.id}`} />}
                  meta={surface.status && <StatusGlyph status={surface.status} hideLabel />}
                  selected={selectedSubject === `surface:${surface.id}`}
                  onClick={() => handleSurfaceClick(surface)}
                />
              ))}
            </List>
          </PanelBody>
        </Panel>
      );
    }

    if (activeTab === 'implementation') {
      return (
        <Panel>
          <PanelHeader title="Zones" meta={mapData.zones.length} />
          <PanelBody>
            <List aria-label="Zones">
              {mapData.zones.map(zone => (
                <ListItem
                  key={zone.id}
                  title={zone.title}
                  sub={<SubjectId subject={`zone:${zone.id}`} />}
                  meta={<Tag>{zone.kind}</Tag>}
                  selected={selectedSubject === `zone:${zone.id}`}
                  onClick={() => handleZoneClick(zone)}
                />
              ))}
            </List>
          </PanelBody>
        </Panel>
      );
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <Panel>
          <PanelHeader title="Critical Items" meta={criticals.length} />
          <PanelBody>
            <List aria-label="Critical items">
              {criticals.map(crit => (
                <ListItem
                  key={crit.subject}
                  title={titleFor(crit.subject)}
                  sub={<SubjectId subject={crit.subject} />}
                  meta={<Criticality level="critical" hideLabel />}
                  selected={selectedSubject === crit.subject}
                  onClick={() => handleSubjectClick(crit.subject)}
                />
              ))}
            </List>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="All Ownership" meta={mapData.ownership.length} />
          <PanelBody>
            <List aria-label="All ownership">
              {mapData.ownership.map(own => (
                <ListItem
                  key={own.subject}
                  title={titleFor(own.subject)}
                  sub={own.owners.join(', ')}
                  meta={getCriticality(own.subject)?.level === 'critical' && <Criticality level="critical" hideLabel />}
                  selected={selectedSubject === own.subject}
                  onClick={() => handleSubjectClick(own.subject)}
                />
              ))}
            </List>
          </PanelBody>
        </Panel>
      </div>
    );
  };

  const renderDetail = () => {
    if (!selectedItem) {
      if (activeTab === 'product') {
        return (
          <Panel>
            <PanelHeader title="Surfaces & Features" />
            <PanelBody>
              <Text as="p" tone="muted">Select a surface to view its features.</Text>
              {mapData.surfaces.map(surface => {
                const surfaceFeatures = mapData.features.filter(f => f.surface === surface.id);
                return (
                  <Section key={surface.id} title={surface.title}>
                    <Text as="p" tone="muted" style={{ marginTop: '-8px', marginBottom: '12px' }}>{surface.what}</Text>
                    {surfaceFeatures.length > 0 && featureTable(surfaceFeatures, `${surface.title} features`)}
                  </Section>
                );
              })}
            </PanelBody>
          </Panel>
        );
      }

      if (activeTab === 'implementation') {
        return (
          <Panel>
            <PanelHeader title="Implementation Zones" meta={mapData.zones.length} />
            <DataTable
              caption="Zones"
              columns={zoneColumns}
              rows={mapData.zones}
              getRowKey={(z) => z.id}
              onRowClick={handleZoneClick}
            />
          </Panel>
        );
      }

      return (
        <Panel>
          <PanelHeader title="Ownership & Criticality" />
          <PanelBody>
            <Text as="p" tone="muted">Select an item to view ownership details.</Text>
          </PanelBody>
        </Panel>
      );
    }

    if (selectedItem.type === 'feature') {
      const feature = selectedItem.data;
      const crit = getCriticality(`feature:${feature.id}`);
      const items: KeyValueItem[] = [
        { term: 'subject', value: <SubjectId subject={`feature:${feature.id}`} /> },
        { term: 'status', value: <StatusGlyph status={feature.status} /> },
        ...(crit ? [{ term: 'criticality', value: <Criticality level={crit.level} /> }] : []),
        { term: 'what', value: feature.what },
        ...(feature.why ? [{ term: 'why', value: feature.why }] : []),
        { term: 'owners', value: <Owners logins={feature.owners} /> },
      ];
      return (
        <Panel>
          <PanelHeader title={feature.title} />
          <PanelBody>
            <KeyValue items={items} />
            {loading && <Text as="p" tone="muted" style={{ marginTop: '24px' }}>Loading pack data...</Text>}
            {packResult && <CopyResultView title="Pack" copyLabel="Copy pack" result={packResult} />}
          </PanelBody>
        </Panel>
      );
    }

    if (selectedItem.type === 'surface') {
      const surface = selectedItem.data;
      const items: KeyValueItem[] = [
        { term: 'subject', value: <SubjectId subject={`surface:${surface.id}`} /> },
        ...(surface.status ? [{ term: 'status', value: <StatusGlyph status={surface.status} /> }] : []),
        { term: 'what', value: surface.what },
        { term: 'owners', value: <Owners logins={surface.owners} /> },
      ];
      return (
        <Panel>
          <PanelHeader title={surface.title} />
          <PanelBody>
            <KeyValue items={items} />
            <Section title="Features">
              {featureTable(mapData.features.filter(f => f.surface === surface.id), `${surface.title} features`)}
            </Section>
          </PanelBody>
        </Panel>
      );
    }

    if (selectedItem.type === 'zone') {
      const zone = selectedItem.data;
      const usedBy = mapData.features.filter(f => f.zones?.includes(zone.id));
      const items: KeyValueItem[] = [
        { term: 'subject', value: <SubjectId subject={`zone:${zone.id}`} /> },
        { term: 'kind', value: <Tag>{zone.kind}</Tag> },
        ...(zone.paths && zone.paths.length > 0
          ? [{ term: 'paths', value: zone.paths.map((path) => <InlineCode key={path}>{path}</InlineCode>) }]
          : []),
      ];
      return (
        <Panel>
          <PanelHeader title={zone.title} />
          <PanelBody>
            <KeyValue items={items} />
            <Section title="Used by Features">
              {usedBy.length > 0 ? (
                <List aria-label="Used by features">
                  {usedBy.map(feature => (
                    <ListItem
                      key={feature.id}
                      title={feature.title}
                      sub={<SubjectId subject={`feature:${feature.id}`} />}
                      meta={<StatusGlyph status={feature.status} />}
                      onClick={() => handleFeatureClick(feature)}
                    />
                  ))}
                </List>
              ) : (
                <Text as="p" tone="muted">No features reference this zone.</Text>
              )}
            </Section>
          </PanelBody>
        </Panel>
      );
    }

    return (
      <Panel>
        <PanelHeader title="Ownership" meta={<SubjectId subject={selectedItem.subject} />} />
        <PanelBody>
          {loading && <Text as="p" tone="muted">Loading ownership data...</Text>}
          {whoOwnsResult && <CopyResultView title="Who owns" copyLabel="Copy whoowns" result={whoOwnsResult} />}
        </PanelBody>
      </Panel>
    );
  };

  return (
    <main style={{ maxWidth: '1400px', margin: '0 auto', padding: '32px 24px' }}>
      {mapData.warnings.length > 0 && (
        <Callout tone="pending" title="Validation warnings" style={{ marginBottom: '24px' }}>
          <ul style={{ margin: 0, paddingLeft: '20px' }}>
            {mapData.warnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </Callout>
      )}

      <Tabs aria-label="Lens" items={tabs} value={activeTab} onChange={setActiveTab} style={{ marginBottom: '24px' }} />

      <div style={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: '24px', alignItems: 'start' }}>
        <div>{renderSidebar()}</div>
        <div>{renderDetail()}</div>
      </div>
    </main>
  );
}
