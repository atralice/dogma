'use client';

import Link from 'next/link';
import { Panel, PanelHeader, DataTable, Text, InlineCode, type Column } from '@appmap/ui';
import type { Module } from '@appmap/core';

interface ImplementationViewProps {
  owner: string;
  repo: string;
  modules: Module[];
}

export default function ImplementationView({ owner, repo, modules }: ImplementationViewProps) {
  const basePath = `/r/${owner}/${repo}`;

  const columns: Column<Module>[] = [
    { 
      key: 'module', 
      header: 'Module', 
      render: (z: Module) => (
        <div>
          <Link href={`${basePath}/m/${z.id}`} style={{ textDecoration: 'none', color: 'inherit', fontWeight: 600 }}>
            {z.title}
          </Link>
          <div style={{ marginTop: '4px' }}>
            <InlineCode>{`module:${z.id}`}</InlineCode>
          </div>
        </div>
      ),
    },
    {
      key: 'paths',
      header: 'Paths',
      render: (z: Module) => (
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
        <PanelHeader title="Modules" meta={modules.length} />
        <DataTable
          caption="Modules"
          columns={columns}
          rows={modules}
          getRowKey={(z) => z.id}
        />
      </Panel>
    </main>
  );
}
