'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, InlineCode, List, ListItem, KeyValue, CriticalMark, OwnerList, type KeyValueItem, Breadcrumb } from '@appmap/ui';
import type { ModuleView as ModuleViewType } from '@/lib/glance';
import { E2ETests } from '../../E2ETests';
import { E2ETabs } from '../../E2ETabs';

interface Props {
  owner: string;
  repo: string;
  module: ModuleViewType;
  appName?: string;
}

export default function ModuleView({ owner, repo, module, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const repoLabel = appName || `${owner}/${repo}`;

  const details: KeyValueItem[] = [
    {
      term: 'Control',
      value: (
        <>
          {module.control.critical && <CriticalMark hideLabel />}
          <Text>{module.control.line}</Text>
        </>
      ),
    },
    { term: 'E2E tests', value: <E2ETests e2e={module.e2e} /> },
    { term: 'Owners', value: <OwnerList people={module.owners} showRoles /> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Breadcrumb
        linkAs={Link}
        style={{ marginBottom: '16px' }}
        items={[{ label: repoLabel, href: basePath }, { label: 'Implementation', href: `${basePath}/implementation` }, { label: module.title }]}
      />

      {/* Module header */}
      <div style={{ marginBottom: '16px' }}>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
          {module.title}
        </Text>
        <Text as="p" tone="muted" style={{ fontSize: '14px' }}>
          <InlineCode>{`module:${module.id}`}</InlineCode>
        </Text>
      </div>

      <E2ETabs basePath={basePath} kind="module" id={module.id} current="overview" gap={module.e2e.gap} />

      {/* Details */}
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody>
          <KeyValue items={details} />
        </PanelBody>
      </Panel>

      {/* Paths */}
      {module.paths.length > 0 && (
        <Panel style={{ marginBottom: '24px' }}>
          <PanelHeader title="Paths" meta={module.paths.length} />
          <PanelBody>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {module.paths.map((path) => (
                <InlineCode key={path}>{path}</InlineCode>
              ))}
            </div>
          </PanelBody>
        </Panel>
      )}

      {/* Used by Features */}
      <Panel>
        <PanelHeader 
          title="Used by Features" 
          meta={module.usedByFeatures.length} 
        />
        {module.usedByFeatures.length === 0 ? (
          <PanelBody>
            <Text tone="muted">No features reference this module.</Text>
          </PanelBody>
        ) : (
          <PanelBody>
            <List aria-label="Features using this module">
            {module.usedByFeatures.map((feature) => (
              <ListItem
                key={feature.id}
                title={feature.title}
                sub={feature.surfaceTitle}
                meta={feature.critical && <CriticalMark hideLabel />}
                href={`${basePath}/f/${feature.id}`}
                linkAs={Link}
              />
            ))}
            </List>
          </PanelBody>
        )}
      </Panel>
    </main>
  );
}
