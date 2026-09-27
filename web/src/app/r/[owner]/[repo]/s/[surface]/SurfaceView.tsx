'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, Criticality, Owner, DataTable, type Column } from '@appmap/ui';
import type { SurfaceView as SurfaceViewType } from '@/lib/glance';

interface Props {
  owner: string;
  repo: string;
  surface: SurfaceViewType;
  appName?: string;
}

function StatusBadge({ status }: { status: 'in-flight' | 'shipped' | 'parked' }) {
  const colors = {
    'in-flight': { bg: '#E0F2FE', text: '#0369A1' },
    'shipped': { bg: '#D1FAE5', text: '#065F46' },
    'parked': { bg: '#FEF3C7', text: '#92400E' },
  };
  const color = colors[status];
  return (
    <span style={{ 
      padding: '4px 12px', 
      borderRadius: '4px', 
      fontSize: '13px', 
      fontWeight: 500,
      backgroundColor: color.bg,
      color: color.text,
    }}>
      {status === 'in-flight' ? 'in flight' : status}
    </span>
  );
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
      key: 'status', 
      header: 'Status', 
      render: (f: typeof surface.features[0]) => <StatusBadge status={f.status} />,
    },
    {
      key: 'criticality',
      header: 'Criticality',
      render: (f: typeof surface.features[0]) => f.criticality ? <Criticality level={f.criticality} /> : <Text variant="small" tone="faint">—</Text>,
    },
    { 
      key: 'owners', 
      header: 'Owners', 
      render: (f: typeof surface.features[0]) => (
        <span style={{ display: 'inline-flex', gap: '8px' }}>
          {f.owners.map((login: string) => <Owner key={login} login={login} />)}
        </span>
      ),
    },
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
