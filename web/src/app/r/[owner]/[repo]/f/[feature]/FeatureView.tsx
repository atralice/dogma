'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Panel, 
  PanelBody, 
  PanelHeader, 
  Text, 
  KeyValue, 
  type KeyValueItem,
  Criticality,
  Owner,
  InlineCode,
  Button,
  Modal,
  CodeBlock,
  Tag,
} from '@appmap/ui';
import type { FeatureView as FeatureViewType } from '@/lib/glance';
import { packFeature } from '@/lib/actions';

interface Props {
  owner: string;
  repo: string;
  feature: FeatureViewType;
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

export default function FeatureView({ owner, repo, feature, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const [packOpen, setPackOpen] = useState(false);
  const [packData, setPackData] = useState<{ json: any; markdown: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const repoLabel = appName || `${owner}/${repo}`;

  const handleCopyPack = async () => {
    setLoading(true);
    try {
      const result = await packFeature(owner, repo, `feature:${feature.id}`);
      setPackData(result);
      setPackOpen(true);
    } catch (error) {
      console.error('Failed to load pack:', error);
    } finally {
      setLoading(false);
    }
  };

  const items: KeyValueItem[] = [
    { term: 'ID', value: <InlineCode>{`feature:${feature.id}`}</InlineCode> },
    { term: 'Status', value: <StatusBadge status={feature.status} /> },
    { term: 'Surface', value: (
      <Link href={`${basePath}/s/${feature.surfaceId}`} style={{ textDecoration: 'none', color: 'var(--text-link)' }}>
        {feature.surfaceTitle}
      </Link>
    )},
    { term: 'Description', value: feature.what || 'No description yet' },
    ...(feature.why ? [{ term: 'Why', value: feature.why }] : []),
    ...(feature.criticality ? [{ term: 'Criticality', value: <Criticality level={feature.criticality} /> }] : []),
    { 
      term: 'Owners', 
      value: (
        <span style={{ display: 'inline-flex', gap: '8px' }}>
          {feature.owners.map((login) => <Owner key={login} login={login} />)}
        </span>
      ),
    },
    { term: 'Reach', value: <Text tone="muted">No reach recorded</Text> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      {/* Breadcrumb */}
      <div style={{ marginBottom: '16px' }}>
        <Link href={basePath} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
          {repoLabel}
        </Link>
        <span style={{ margin: '0 8px', color: 'var(--text-faint)' }}>›</span>
        <Link href={`${basePath}/s/${feature.surfaceId}`} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
          {feature.surfaceTitle}
        </Link>
        <span style={{ margin: '0 8px', color: 'var(--text-faint)' }}>›</span>
        <Text as="span" variant="body">{feature.title}</Text>
      </div>

      {/* Feature header */}
      <div style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
        <div>
          <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
            {feature.title}
          </Text>
        </div>
        <Button size="sm" variant="secondary" onClick={handleCopyPack} disabled={loading}>
          {loading ? 'Loading...' : 'Copy agent pack'}
        </Button>
      </div>

      {/* Details */}
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody>
          <KeyValue items={items} />
        </PanelBody>
      </Panel>

      {/* Zones */}
      {feature.zones.length > 0 && (
        <Panel style={{ marginBottom: '24px' }}>
          <PanelHeader title="Zones" meta={feature.zones.length} />
          <PanelBody>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {feature.zones.map((zone) => (
                <Link 
                  key={zone.id} 
                  href={`${basePath}/z/${zone.id}`}
                  style={{ textDecoration: 'none' }}
                >
                  <Tag>{zone.title}</Tag>
                </Link>
              ))}
            </div>
          </PanelBody>
        </Panel>
      )}

      {/* Dependencies */}
      {feature.dependsOn.length > 0 && (
        <Panel style={{ marginBottom: '24px' }}>
          <PanelHeader title="Dependencies" meta={feature.dependsOn.length} />
          <PanelBody>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {feature.dependsOn.map((dep) => (
                <InlineCode key={dep}>{dep}</InlineCode>
              ))}
            </div>
          </PanelBody>
        </Panel>
      )}

      {/* Decisions */}
      {feature.decisions.length > 0 && (
        <Panel>
          <PanelHeader title="Decisions" meta={feature.decisions.length} />
          <PanelBody>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {feature.decisions.map((decision) => (
                <div key={decision.id}>
                  <Text as="div" variant="body" style={{ fontWeight: 600, marginBottom: '8px' }}>
                    {decision.chosen} over {decision.rejected}
                  </Text>
                  <div style={{ display: 'grid', gap: '8px' }}>
                    <div>
                      <Text as="span" variant="small" tone="muted">Why chosen: </Text>
                      <Text as="span" variant="small">{decision.whyChosen}</Text>
                    </div>
                    <div>
                      <Text as="span" variant="small" tone="muted">Why rejected: </Text>
                      <Text as="span" variant="small">{decision.whyRejected}</Text>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </PanelBody>
        </Panel>
      )}

      {/* Pack Modal */}
      {packOpen && packData && (
        <Modal
          open={packOpen}
          onClose={() => setPackOpen(false)}
          title="Agent Pack"
          style={{ maxWidth: '800px', width: '90vw' }}
        >
          <div style={{ padding: '24px' }}>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <Button 
                size="sm" 
                onClick={() => navigator.clipboard.writeText(packData.markdown)}
              >
                Copy markdown
              </Button>
              <Button 
                size="sm" 
                onClick={() => navigator.clipboard.writeText(JSON.stringify(packData.json, null, 2))}
              >
                Copy JSON
              </Button>
            </div>
            <CodeBlock prompt={null} style={{ maxHeight: '500px', overflow: 'auto' }}>
              {packData.markdown}
            </CodeBlock>
          </div>
        </Modal>
      )}
    </main>
  );
}
