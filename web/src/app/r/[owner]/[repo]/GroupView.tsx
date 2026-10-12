'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, CriticalMark, DataTable, KeyValue, OwnerList, TextLink, Tag, type Column, type KeyValueItem, Breadcrumb } from '@appmap/ui';
import type { FeatureGroupings, FlowView as FlowViewModel, GroupFeature } from '@/lib/flows';

// The flow page: the steps of a flow, in user words, with a link to each feature.

type Row = GroupFeature & { step?: number; optional?: boolean };

/** A feature's flows as tag items: "Onboarding (step 2 of 6)". */
export const flowSteps = (flows: FeatureGroupings['flows']) =>
  flows.map((f) => ({ id: f.id, title: `${f.title} (step ${f.step} of ${f.steps}${f.optional ? ', optional' : ''})` }));

/** Tags. With a route (`fl`) each one links to its page; without, it is plain text: surfaces, modules and roles have no page (D-46). */
export function Tags({ basePath, route, items, none }: { basePath?: string; route?: string; items: Array<{ id: string; title: string }>; none: string }) {
  if (items.length === 0) return <Text tone="muted">{none}</Text>;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px' }}>
      {items.map((x) =>
        route && basePath ? (
          <Link key={x.id} href={`${basePath}/${route}/${x.id}`} style={{ textDecoration: 'none' }}>
            <Tag>{x.title}</Tag>
          </Link>
        ) : (
          <Tag key={x.id}>{x.title}</Tag>
        )
      )}
    </span>
  );
}

function Features({ basePath, title, rows, caption }: { basePath: string; title: string; rows: Row[]; caption: string }) {
  const columns: Column<Row>[] = [
    { key: 'step', header: 'Step', render: (f: Row) => <Text variant="small">{f.step}{f.optional ? ' (optional)' : ''}</Text> },
    { key: 'title', header: 'Feature', render: (f: Row) => <TextLink as={Link} href={`${basePath}/f/${f.id}`}>{f.title}</TextLink> },
    { key: 'what', header: 'Description', render: (f: Row) => <Text tone="muted">{f.what || 'No description yet'}</Text> },
    { key: 'surface', header: 'Surface', render: (f: Row) => <Text>{f.surfaceTitle}</Text> },
    { key: 'critical', header: 'Critical', render: (f: Row) => (f.critical ? <CriticalMark /> : <Text variant="small" tone="faint">—</Text>) },
  ];
  return (
    <Panel>
      <PanelHeader title={title} meta={`${rows.length} feature${rows.length === 1 ? '' : 's'}`} />
      {rows.length === 0 ? (
        <PanelBody><Text tone="muted">No features yet.</Text></PanelBody>
      ) : (
        <DataTable caption={caption} columns={columns} rows={rows} getRowKey={(f) => f.id} />
      )}
    </Panel>
  );
}

export function FlowView({ owner, repo, flow, appName }: { owner: string; repo: string; flow: FlowViewModel; appName?: string }) {
  const basePath = `/r/${owner}/${repo}`;
  const details: KeyValueItem[] = [
    { term: 'ID', value: <Text variant="small">{`flow:${flow.id}`}</Text> },
    { term: 'Reach', value: flow.reach || <Text tone="muted">No reach recorded</Text> },
    { term: 'Surfaces', value: <Tags items={flow.surfaces} none="None" /> },
    { term: 'Roles', value: <Tags items={flow.roles} none="No role recorded" /> },
    { term: 'Risk', value: <Text>{flow.risk}</Text> },
    { term: 'Owners', value: <OwnerList people={flow.owners} showRoles /> },
  ];
  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Breadcrumb linkAs={Link} style={{ marginBottom: '16px' }} items={[{ label: appName || `${owner}/${repo}`, href: basePath }, { label: 'Flows', href: `${basePath}#flows` }, { label: flow.title }]} />
      <div style={{ marginBottom: '16px' }}>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>{flow.title}</Text>
        {flow.what && <Text as="p" tone="muted" style={{ fontSize: '16px' }}>{flow.what}</Text>}
      </div>
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody><KeyValue items={details} /></PanelBody>
      </Panel>
      <Features basePath={basePath} title="Steps" caption={`${flow.title} steps`} rows={flow.steps} />
    </main>
  );
}
