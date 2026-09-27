'use client';

import Link from 'next/link';
import { Panel, PanelHeader, DataTable, Text, Tag, InlineCode, type Column } from '@appmap/ui';
import type { Zone } from '@appmap/core';

interface ImplementationViewProps {
  owner: string;
  repo: string;
  zones: Zone[];
}

export default function ImplementationView({ owner, repo, zones }: ImplementationViewProps) {
  const basePath = `/r/${owner}/${repo}`;

  const columns: Column<Zone>[] = [
    { 
      key: 'zone', 
      header: 'Zone', 
      render: (z: Zone) => (
        <div>
          <Link href={`${basePath}/z/${z.id}`} style={{ textDecoration: 'none', color: 'inherit', fontWeight: 600 }}>
            {z.title}
          </Link>
          <div style={{ marginTop: '4px' }}>
            <InlineCode>{`zone:${z.id}`}</InlineCode>
          </div>
        </div>
      ),
    },
    { 
      key: 'kind', 
      header: 'Kind', 
      render: (z: Zone) => <Tag>{z.kind}</Tag>,
    },
    {
      key: 'paths',
      header: 'Paths',
      render: (z: Zone) => (
        <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px' }}>
          {z.paths?.slice(0, 3).map((path: string) => (
            <InlineCode key={path}>{path}</InlineCode>
          ))}
          {z.paths && z.paths.length > 3 && (
            <Text variant="small" tone="faint">+{z.paths.length - 3}</Text>
          )}
        </span>
      ),
    },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '24px' }}>
        Implementation
      </Text>
      <Panel>
        <PanelHeader title="Zones" meta={zones.length} />
        <DataTable
          caption="Zones"
          columns={columns}
          rows={zones}
          getRowKey={(z) => z.id}
        />
      </Panel>
    </main>
  );
}
