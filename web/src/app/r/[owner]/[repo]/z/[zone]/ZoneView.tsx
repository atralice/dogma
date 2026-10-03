'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, InlineCode, List, ListItem, KeyValue, Criticality, type KeyValueItem } from '@appmap/ui';
import type { ZoneView as ZoneViewType } from '@/lib/glance';
import { Owners } from '../../Owners';

interface Props {
  owner: string;
  repo: string;
  zone: ZoneViewType;
  appName?: string;
}

export default function ZoneView({ owner, repo, zone, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const repoLabel = appName || `${owner}/${repo}`;

  const details: KeyValueItem[] = [
    {
      term: 'Control',
      value: (
        <>
          {zone.control.critical && <Criticality level="critical" hideLabel />}
          <Text>{zone.control.line}</Text>
        </>
      ),
    },
    { term: 'Owners', value: <Owners names={zone.owners} /> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      {/* Breadcrumb */}
      <div style={{ marginBottom: '16px' }}>
        <Link href={basePath} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
          {repoLabel}
        </Link>
        <span style={{ margin: '0 8px', color: 'var(--text-faint)' }}>›</span>
        <Link href={`${basePath}/implementation`} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
          Implementation
        </Link>
        <span style={{ margin: '0 8px', color: 'var(--text-faint)' }}>›</span>
        <Text as="span" variant="body">{zone.title}</Text>
      </div>

      {/* Zone header */}
      <div style={{ marginBottom: '32px' }}>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
          {zone.title}
        </Text>
        <Text as="p" tone="muted" style={{ fontSize: '14px' }}>
          <InlineCode>{`zone:${zone.id}`}</InlineCode>
        </Text>
      </div>

      {/* Details */}
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody>
          <KeyValue items={details} />
        </PanelBody>
      </Panel>

      {/* Paths */}
      {zone.paths.length > 0 && (
        <Panel style={{ marginBottom: '24px' }}>
          <PanelHeader title="Paths" meta={zone.paths.length} />
          <PanelBody>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {zone.paths.map((path) => (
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
          meta={zone.usedByFeatures.length} 
        />
        {zone.usedByFeatures.length === 0 ? (
          <PanelBody>
            <Text tone="muted">No features reference this zone.</Text>
          </PanelBody>
        ) : (
          <PanelBody>
            <List aria-label="Features using this zone">
            {zone.usedByFeatures.map((feature) => (
              <ListItem
                key={feature.id}
                title={feature.title}
                sub={feature.surfaceTitle}
                meta={feature.critical && <Criticality level="critical" hideLabel />}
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
