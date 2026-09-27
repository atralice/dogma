'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, Tag, Callout } from '@appmap/ui';
import type { GlanceView as GlanceViewType } from '@/lib/glance';

interface Props {
  owner: string;
  repo: string;
  glance: GlanceViewType;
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
      padding: '2px 8px', 
      borderRadius: '4px', 
      fontSize: '12px', 
      fontWeight: 500,
      backgroundColor: color.bg,
      color: color.text,
    }}>
      {status === 'in-flight' ? 'in flight' : status}
    </span>
  );
}

export default function GlanceView({ owner, repo, glance }: Props) {
  const [warningsExpanded, setWarningsExpanded] = useState(false);
  const basePath = `/r/${owner}/${repo}`;

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      {/* App description */}
      <div style={{ marginBottom: '32px' }}>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
          {glance.name}
        </Text>
        {glance.description && (
          <Text as="p" tone="muted" style={{ fontSize: '16px' }}>
            {glance.description}
          </Text>
        )}
      </div>

      {/* Totals */}
      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <div style={{ padding: '16px', border: '1px solid var(--border-default)', borderRadius: '8px', minWidth: '140px' }}>
          <Text as="div" variant="small" tone="muted">Surfaces</Text>
          <Text as="div" variant="heading" style={{ fontSize: '24px', marginTop: '4px' }}>
            {glance.totals.surfaces}
          </Text>
        </div>
        <div style={{ padding: '16px', border: '1px solid var(--border-default)', borderRadius: '8px', minWidth: '140px' }}>
          <Text as="div" variant="small" tone="muted">Features</Text>
          <Text as="div" variant="heading" style={{ fontSize: '24px', marginTop: '4px' }}>
            {glance.totals.features}
          </Text>
        </div>
        <div style={{ padding: '16px', border: '1px solid var(--border-default)', borderRadius: '8px', minWidth: '140px' }}>
          <Text as="div" variant="small" tone="muted">Shipped</Text>
          <Text as="div" variant="heading" style={{ fontSize: '24px', marginTop: '4px', color: '#065F46' }}>
            {glance.totals.shipped}
          </Text>
        </div>
        <div style={{ padding: '16px', border: '1px solid var(--border-default)', borderRadius: '8px', minWidth: '140px' }}>
          <Text as="div" variant="small" tone="muted">In flight</Text>
          <Text as="div" variant="heading" style={{ fontSize: '24px', marginTop: '4px', color: '#0369A1' }}>
            {glance.totals.inFlight}
          </Text>
        </div>
        <div style={{ padding: '16px', border: '1px solid var(--border-default)', borderRadius: '8px', minWidth: '140px' }}>
          <Text as="div" variant="small" tone="muted">Parked</Text>
          <Text as="div" variant="heading" style={{ fontSize: '24px', marginTop: '4px', color: '#92400E' }}>
            {glance.totals.parked}
          </Text>
        </div>
      </div>

      {/* Deprecated note */}
      {glance.totals.deprecatedHidden > 0 && (
        <div style={{ marginBottom: '16px' }}>
          <Text as="p" variant="small" tone="faint">
            {glance.totals.deprecatedHidden} deprecated feature{glance.totals.deprecatedHidden === 1 ? '' : 's'} hidden
          </Text>
        </div>
      )}

      {/* Warnings */}
      {glance.warnings.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <button
            onClick={() => setWarningsExpanded(!warningsExpanded)}
            style={{
              all: 'unset',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: 'var(--text-warning)',
              fontWeight: 500,
            }}
          >
            <span>{warningsExpanded ? '▼' : '▶'}</span>
            <span>{glance.warnings.length} validation warning{glance.warnings.length === 1 ? '' : 's'}</span>
          </button>
          {warningsExpanded && (
            <ul style={{ marginTop: '8px', paddingLeft: '28px', listStyle: 'disc' }}>
              {glance.warnings.map((warning, i) => (
                <li key={i}>
                  <Text tone="muted">{warning}</Text>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* In flight now */}
      {glance.inFlight.length > 0 && (
        <div style={{ marginBottom: '32px' }}>
          <Text as="h2" variant="heading" style={{ marginBottom: '16px' }}>
            In flight now
          </Text>
          <div style={{ display: 'grid', gap: '12px' }}>
            {glance.inFlight.map((feature) => (
              <Link
                key={feature.id}
                href={`${basePath}/f/${feature.id}`}
                style={{
                  display: 'block',
                  padding: '16px',
                  border: '1px solid var(--border-default)',
                  borderRadius: '8px',
                  textDecoration: 'none',
                  color: 'inherit',
                  transition: 'border-color 0.2s',
                }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = 'var(--border-strong)'}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border-default)'}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '8px' }}>
                  <Text as="div" variant="body" style={{ fontWeight: 600 }}>
                    {feature.title}
                  </Text>
                  <Tag>{feature.surfaceTitle}</Tag>
                </div>
                <Text as="div" tone="muted" variant="small">
                  {feature.what}
                </Text>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Surface grid */}
      <div>
        <Text as="h2" variant="heading" style={{ marginBottom: '16px' }}>
          Surfaces
        </Text>
        {glance.surfaces.length === 0 ? (
          <Panel>
            <PanelBody>
              <Text tone="muted">No surfaces mapped yet.</Text>
            </PanelBody>
          </Panel>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '16px' }}>
            {glance.surfaces.map((surface) => (
              <div key={surface.id}>
                <Link
                  href={`${basePath}/s/${surface.id}`}
                  style={{
                    display: 'block',
                    textDecoration: 'none',
                    color: 'inherit',
                  }}
                >
                  <Panel style={{ height: '100%', cursor: 'pointer', transition: 'border-color 0.2s' }}>
                    <PanelHeader 
                      title={surface.title} 
                      meta={`${surface.counts.total} feature${surface.counts.total === 1 ? '' : 's'}`}
                    />
                    <PanelBody>
                      <Text as="p" tone="muted" variant="small" style={{ marginBottom: '16px' }}>
                        {surface.what}
                      </Text>
                      {surface.features.length === 0 ? (
                        <Text as="p" tone="faint" variant="small">
                          No features mapped yet.
                        </Text>
                      ) : (
                        <>
                          <div style={{ display: 'flex', gap: '12px', marginBottom: '12px', flexWrap: 'wrap' }}>
                            {surface.counts.inFlight > 0 && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <StatusBadge status="in-flight" />
                                <Text variant="small">{surface.counts.inFlight}</Text>
                              </div>
                            )}
                            {surface.counts.shipped > 0 && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <StatusBadge status="shipped" />
                                <Text variant="small">{surface.counts.shipped}</Text>
                              </div>
                            )}
                            {surface.counts.parked > 0 && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <StatusBadge status="parked" />
                                <Text variant="small">{surface.counts.parked}</Text>
                              </div>
                            )}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {surface.features.slice(0, 3).map((feature) => (
                              <Link
                                key={feature.id}
                                href={`${basePath}/f/${feature.id}`}
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  textDecoration: 'none',
                                  color: 'inherit',
                                }}
                              >
                                <StatusBadge status={feature.status} />
                                <Text variant="small" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {feature.title}
                                </Text>
                              </Link>
                            ))}
                            {surface.features.length > 3 && (
                              <Text variant="small" tone="faint">
                                +{surface.features.length - 3} more
                              </Text>
                            )}
                          </div>
                        </>
                      )}
                    </PanelBody>
                  </Panel>
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
