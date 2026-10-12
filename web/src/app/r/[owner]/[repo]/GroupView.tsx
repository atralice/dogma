'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, CriticalMark, DataTable, KeyValue, OwnerList, TextLink, Tag, type Column, type KeyValueItem, Breadcrumb } from '@appmap/ui';
import type { FeatureGroupings, FlowView as FlowViewModel, GroupFeature, RoleView as RoleViewModel } from '@/lib/flows';
import { E2ETabs } from './E2ETabs';

// Flow and role pages: a grouping of features, with links to each feature and to the other groupings.

type Row = GroupFeature & { step?: number; optional?: boolean };

/** A feature's flows as tag items: "Onboarding (step 2 of 6)". */
export const flowSteps = (flows: FeatureGroupings['flows']) =>
  flows.map((f) => ({ id: f.id, title: `${f.title} (step ${f.step} of ${f.steps}${f.optional ? ', optional' : ''})` }));

export function Tags({ basePath, route, items, none }: { basePath: string; route: string; items: Array<{ id: string; title: string }>; none: string }) {
  if (items.length === 0) return <Text tone="muted">{none}</Text>;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px' }}>
      {items.map((x) => (
        <Link key={x.id} href={`${basePath}/${route}/${x.id}`} style={{ textDecoration: 'none' }}>
          <Tag>{x.title}</Tag>
        </Link>
      ))}
    </span>
  );
}

function Features({ basePath, title, rows, caption, steps }: { basePath: string; title: string; rows: Row[]; caption: string; steps: boolean }) {
  const columns: Column<Row>[] = [
    ...(steps ? [{ key: 'step', header: 'Step', render: (f: Row) => <Text variant="small">{f.step}{f.optional ? ' (optional)' : ''}</Text> }] : []),
    { key: 'title', header: 'Feature', render: (f: Row) => <TextLink as={Link} href={`${basePath}/f/${f.id}`}>{f.title}</TextLink> },
    { key: 'what', header: 'Description', render: (f: Row) => <Text tone="muted">{f.what || 'No description yet'}</Text> },
    { key: 'surface', header: 'Surface', render: (f: Row) => <TextLink as={Link} href={`${basePath}/s/${f.surfaceId}`}>{f.surfaceTitle}</TextLink> },
    { key: 'modules', header: 'Modules', render: (f: Row) => <Tags basePath={basePath} route="m" items={f.modules} none="—" /> },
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

function Shell({ basePath, appName, crumb, title, what, tabs, details, children }: { basePath: string; appName: string; crumb: string; title: string; what?: string; tabs?: React.ReactNode; details: KeyValueItem[]; children: React.ReactNode }) {
  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Breadcrumb linkAs={Link} style={{ marginBottom: '16px' }} items={[{ label: appName, href: basePath }, { label: crumb, href: `${basePath}/map` }, { label: title }]} />
      <div style={{ marginBottom: '16px' }}>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>{title}</Text>
        {what && <Text as="p" tone="muted" style={{ fontSize: '16px' }}>{what}</Text>}
      </div>
      {tabs}
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody><KeyValue items={details} /></PanelBody>
      </Panel>
      {children}
    </main>
  );
}

export function FlowView({ owner, repo, flow, appName }: { owner: string; repo: string; flow: FlowViewModel; appName?: string }) {
  const basePath = `/r/${owner}/${repo}`;
  const details: KeyValueItem[] = [
    { term: 'ID', value: <Text variant="small">{`flow:${flow.id}`}</Text> },
    { term: 'Reach', value: flow.reach || <Text tone="muted">No reach recorded</Text> },
    { term: 'Surfaces', value: <Tags basePath={basePath} route="s" items={flow.surfaces} none="None" /> },
    { term: 'Modules', value: <Tags basePath={basePath} route="m" items={flow.modules} none="None" /> },
    { term: 'Roles', value: <Tags basePath={basePath} route="ro" items={flow.roles} none="No role recorded" /> },
    { term: 'Risk', value: <Text>{flow.risk}</Text> },
    { term: 'Owners', value: <OwnerList people={flow.owners} showRoles /> },
  ];
  return (
    <Shell
      basePath={basePath}
      appName={appName || `${owner}/${repo}`}
      crumb="Flows"
      title={flow.title}
      what={flow.what}
      tabs={<E2ETabs basePath={basePath} kind="flow" id={flow.id} current="overview" />}
      details={details}
    >
      <Features basePath={basePath} title="Steps" caption={`${flow.title} steps`} rows={flow.steps} steps />
    </Shell>
  );
}

export function RoleView({ owner, repo, role, appName }: { owner: string; repo: string; role: RoleViewModel; appName?: string }) {
  const basePath = `/r/${owner}/${repo}`;
  const details: KeyValueItem[] = [
    { term: 'ID', value: <Text variant="small">{`role:${role.id}`}</Text> },
    { term: 'What', value: <Text>A kind of user of {appName || repo}. The map calls roles audiences.</Text> },
    { term: 'Flows', value: <Tags basePath={basePath} route="fl" items={role.flows} none="In no flow" /> },
    { term: 'Risk', value: <Text>{role.risk}</Text> },
  ];
  return (
    <Shell basePath={basePath} appName={appName || `${owner}/${repo}`} crumb="Roles" title={role.title} details={details}>
      <Features basePath={basePath} title="Features" caption={`Features ${role.title} use`} rows={role.features} steps={false} />
    </Shell>
  );
}
