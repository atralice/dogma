'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, Tag, InlineCode, List, ListItem } from '@appmap/ui';
import type { ZoneView as ZoneViewType } from '@/lib/glance';

interface Props {
  owner: string;
  repo: string;
  zone: ZoneViewType;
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

export default function ZoneView({ owner, repo, zone, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const repoLabel = appName || `${owner}/${repo}`;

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
          <Text as="h1" variant="title">
            {zone.title}
          </Text>
          <Tag>{zone.kind}</Tag>
        </div>
        <Text as="p" tone="muted" style={{ fontSize: '14px' }}>
          <InlineCode>{`zone:${zone.id}`}</InlineCode>
        </Text>
      </div>

      {/* Paths */}
      {zone.paths && zone.paths.length > 0 && (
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
                <Link key={feature.id} href={`${basePath}/f/${feature.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                  <ListItem
                    title={feature.title}
                    sub={feature.surfaceTitle}
                    meta={<StatusBadge status={feature.status} />}
                    onClick={() => {}}
                  />
                </Link>
              ))}
            </List>
          </PanelBody>
        )}
      </Panel>
    </main>
  );
}
