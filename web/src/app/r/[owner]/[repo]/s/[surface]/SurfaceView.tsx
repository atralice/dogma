'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, CriticalMark, DataTable, KeyValue, OwnerList, type Column, type KeyValueItem, Breadcrumb } from '@appmap/ui';
import type { SurfaceView as SurfaceViewType } from '@/lib/glance';
import { E2ETests } from '../../E2ETests';
import { E2ETabs } from '../../E2ETabs';

interface Props {
  owner: string;
  repo: string;
  surface: SurfaceViewType;
  appName?: string;
}

export default function SurfaceView({ owner, repo, surface, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const repoLabel = appName || `${owner}/${repo}`;

  const columns: Column<typeof surface.features[0]>[] = [
    { 
      key: 'title', 
      header: 'Feature', 
      render: (f: typeof surface.features[0]) => (
        <Link href={`${basePath}/f/${f.id}`} style={{ textDecoration: 'none', color: 'inherit', fontWeight: 600 }}>
          {f.title}
        </Link>
      ),
    },
    { 
      key: 'what', 
      header: 'Description', 
      render: (f: typeof surface.features[0]) => <Text tone="muted">{f.what || 'No description yet'}</Text>,
    },
    {
      key: 'reach',
      header: 'Reach',
      render: (f: typeof surface.features[0]) => <Text tone="muted">{f.reach || 'No reach recorded'}</Text>,
    },
    {
      key: 'critical',
      header: 'Critical',
      render: (f: typeof surface.features[0]) => f.critical ? <CriticalMark /> : <Text variant="small" tone="faint">—</Text>,
    },
    {
      key: 'e2e',
      header: 'E2E tests',
      render: (f: typeof surface.features[0]) => f.e2e ? <Text variant="small">Yes</Text> : <Text variant="small" tone="faint">None</Text>,
    },
    {
      key: 'owners',
      header: 'Owners',
      render: (f: typeof surface.features[0]) => <OwnerList people={f.owners} />,
    },
  ];

  const details: KeyValueItem[] = [
    { term: 'Reach', value: surface.reach || <Text tone="muted">No reach recorded</Text> },
    {
      term: 'Control',
      value: (
        <>
          {surface.control.critical && <CriticalMark hideLabel />}
          <Text>{surface.control.line}</Text>
        </>
      ),
    },
    { term: 'E2E tests', value: <E2ETests e2e={surface.e2e} /> },
    { term: 'Owners', value: <OwnerList people={surface.owners} showRoles /> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Breadcrumb linkAs={Link} style={{ marginBottom: '16px' }} items={[{ label: repoLabel, href: basePath }, { label: 'Surfaces', href: `${basePath}#surfaces` }, { label: surface.title }]} />

      {/* Surface header */}
      <div style={{ marginBottom: '16px' }}>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
          {surface.title}
        </Text>
        <Text as="p" tone="muted" style={{ fontSize: '16px' }}>
          {surface.what}
        </Text>
      </div>

      <E2ETabs basePath={basePath} kind="surface" id={surface.id} current="overview" gap={surface.e2e.gap} />

      {/* Details */}
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody>
          <KeyValue items={details} />
        </PanelBody>
      </Panel>

      {/* Features */}
      <Panel>
        <PanelHeader 
          title="Features" 
          meta={`${surface.features.length} feature${surface.features.length === 1 ? '' : 's'}`} 
        />
        {surface.features.length === 0 ? (
          <PanelBody>
            <Text tone="muted">No features mapped yet.</Text>
          </PanelBody>
        ) : (
          <DataTable
            caption={`${surface.title} features`}
            columns={columns}
            rows={surface.features}
            getRowKey={(f) => f.id}
          />
        )}
      </Panel>
    </main>
  );
}
