'use client';

import Link from 'next/link';
import { Suspense, use } from 'react';
import { CriticalMark, Disclosure, Panel, PanelBody, PanelHeader, Sparkline, Text } from '@appmap/ui';
import type { GlanceView as GlanceViewType } from '@/lib/glance';
import type { GlanceHistory, GlanceTotals } from '@/lib/glance-history';

interface Props {
  owner: string;
  repo: string;
  glance: GlanceViewType;
  /** The numbers at the last map changes. Null or rejected: no trends. */
  history: Promise<GlanceHistory | null>;
}

/** How one number changed over the last map changes: a sparkline and the change since the first one. */
function Trend({ history, label, field }: { history: Promise<GlanceHistory | null>; label: string; field: keyof GlanceTotals }) {
  const points = use(history)?.points ?? [];
  if (points.length < 2) return null;
  const values = points.map(p => p.totals[field]);
  const delta = values[values.length - 1] - values[0];
  const since = points[0].at.slice(0, 10);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
      <Sparkline values={values} recent={1} label={`${label}: ${values.join(', ')} over the last ${values.length} map changes, since ${since}`} />
      <Text variant="small" tone="faint" title={`Change since ${since}`}>
        {delta > 0 ? `+${delta}` : delta === 0 ? '±0' : `${delta}`}
      </Text>
    </div>
  );
}

function Total({ label, value, field, history }: { label: string; value: number; field: keyof GlanceTotals; history: Promise<GlanceHistory | null> }) {
  return (
    <Panel style={{ padding: '16px', minWidth: '140px' }}>
      <Text as="div" variant="small" tone="muted">{label}</Text>
      <Text as="div" variant="heading" style={{ fontSize: '24px', marginTop: '4px' }}>
        {value}
      </Text>
      <Suspense fallback={null}>
        <Trend history={history} label={label} field={field} />
      </Suspense>
    </Panel>
  );
}

const TOTALS: Array<[keyof GlanceTotals, string]> = [
  ['surfaces', 'Surfaces'],
  ['features', 'Features'],
  ['zones', 'Zones'],
  ['critical', 'Critical'],
  ['decisions', 'Decisions'],
];

export default function GlanceView({ owner, repo, glance, history }: Props) {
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

      {/* Pulse: the numbers, below the main content, since they mean little on their own. */}
      <section id="pulse" aria-labelledby="pulse-title" style={{ marginTop: '40px' }}>
        <Text as="h2" id="pulse-title" variant="heading" style={{ marginBottom: '16px' }}>
          Pulse
        </Text>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          {TOTALS.map(([field, label]) => (
            <Total key={field} label={label} value={glance.totals[field]} field={field} history={history} />
          ))}
        </div>
      </section>
    </main>
  );
}
