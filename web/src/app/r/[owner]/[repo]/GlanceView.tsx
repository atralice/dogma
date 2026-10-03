'use client';

import Link from 'next/link';
import { CriticalMark, Disclosure, Panel, PanelBody, PanelHeader, Text } from '@appmap/ui';
import type { GlanceView as GlanceViewType } from '@/lib/glance';

interface Props {
  owner: string;
  repo: string;
  glance: GlanceViewType;
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <Panel style={{ padding: '16px', minWidth: '140px' }}>
      <Text as="div" variant="small" tone="muted">{label}</Text>
      <Text as="div" variant="heading" style={{ fontSize: '24px', marginTop: '4px' }}>
        {value}
      </Text>
    </Panel>
  );
}

export default function GlanceView({ owner, repo, glance }: Props) {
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
        <Total label="Surfaces" value={glance.totals.surfaces} />
        <Total label="Features" value={glance.totals.features} />
        <Total label="Zones" value={glance.totals.zones} />
        <Total label="Critical" value={glance.totals.critical} />
        <Total label="Decisions" value={glance.totals.decisions} />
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
        <Disclosure
          style={{ marginBottom: '24px' }}
          summary={`${glance.warnings.length} validation warning${glance.warnings.length === 1 ? '' : 's'}`}
        >
          <ul style={{ marginTop: '8px', paddingLeft: '28px', listStyle: 'disc' }}>
            {glance.warnings.map((warning, i) => (
              <li key={i}>
                <Text tone="muted">{warning}</Text>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      {/* Surface grid */}
      <section id="surfaces" aria-labelledby="surfaces-title">
        <Text as="h2" id="surfaces-title" variant="heading" style={{ marginBottom: '16px' }}>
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
              <Panel key={surface.id} style={{ height: '100%' }}>
                <PanelHeader 
                  title={
                    <Link href={`${basePath}/s/${surface.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                      {surface.title}
                    </Link>
                  }
                  meta={
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      {surface.critical && <CriticalMark hideLabel />}
                      {`${surface.features.length} feature${surface.features.length === 1 ? '' : 's'}`}
                    </span>
                  }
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
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {surface.features.slice(0, 3).map((feature) => (
                        <Link
                          key={feature.id}
                          href={`${basePath}/f/${feature.id}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            textDecoration: 'none',
                            color: 'inherit',
                          }}
                        >
                          <Text variant="small" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {feature.title}
                          </Text>
                          {feature.critical && <CriticalMark hideLabel />}
                        </Link>
                      ))}
                      {surface.features.length > 3 && (
                        <Text variant="small" tone="faint">
                          +{surface.features.length - 3} more
                        </Text>
                      )}
                    </div>
                  )}
                </PanelBody>
              </Panel>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
