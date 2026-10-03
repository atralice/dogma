'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, Criticality, DataTable, KeyValue, type Column, type KeyValueItem } from '@appmap/ui';
import type { SurfaceView as SurfaceViewType } from '@/lib/glance';
import { Owners } from '../../Owners';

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
      render: (f: typeof surface.features[0]) => f.critical ? <Criticality level="critical" /> : <Text variant="small" tone="faint">—</Text>,
    },
    {
      key: 'owners',
      header: 'Owners',
      render: (f: typeof surface.features[0]) => <Owners names={f.owners} />,
    },
  ];

  const details: KeyValueItem[] = [
    { term: 'Reach', value: surface.reach || <Text tone="muted">No reach recorded</Text> },
    {
      term: 'Control',
      value: (
        <>
          {surface.control.critical && <Criticality level="critical" hideLabel />}
          <Text>{surface.control.line}</Text>
        </>
      ),
    },
    { term: 'Owners', value: <Owners names={surface.owners} /> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      {/* Breadcrumb */}
      <div style={{ marginBottom: '16px' }}>
        <Link href={basePath} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
          {repoLabel}
        </Link>
        <span style={{ margin: '0 8px', color: 'var(--text-faint)' }}>›</span>
        <Text as="span" variant="body">{surface.title}</Text>
      </div>

      {/* Surface header */}
      <div style={{ marginBottom: '32px' }}>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
          {surface.title}
        </Text>
        <Text as="p" tone="muted" style={{ fontSize: '16px' }}>
          {surface.what}
        </Text>
      </div>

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
