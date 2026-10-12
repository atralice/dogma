'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { CriticalMark, Disclosure, Panel, PanelBody, PanelHeader, Text } from '@appmap/ui';
import type { GlanceView as GlanceViewType } from '@/lib/glance';
import type { WaitingStripView } from '@/lib/waiting';
import { WaitingStrip } from './WaitingStrip';
import { Dashboard } from './Dashboard';
import type { AnswerAction } from './BranchAnswer';
import type { DashboardView } from '@/lib/dashboard-service';

interface Props {
  owner: string;
  repo: string;
  glance: GlanceViewType;
  /** Waiting on you, live from GitHub. Left out: no strip. */
  waiting?: Promise<WaitingStripView | null>;
  /** Needs you and What changed. Left out: none. */
  dashboard?: Promise<DashboardView | null>;
  /** Posts an answer on a branch (a server action). */
  answer?: AnswerAction;
}


type GlancePart = GlanceViewType['surfaces'][number];

function CardGrid({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '16px' }}>{children}</div>;
}

/** Feature links, each with its critical mark. */
function FeatureLinks({ basePath, features }: { basePath: string; features: GlancePart['features'] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {features.map((feature) => (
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
    </div>
  );
}

/** A flow or a surface: its title, what it is, and its first three features. */
function PartCard({ href, basePath, part }: { href: string; basePath: string; part: GlancePart }) {
  return (
    <Panel style={{ height: '100%' }}>
      <PanelHeader
        title={
          <Link href={href} style={{ textDecoration: 'none', color: 'inherit' }}>
            {part.title}
          </Link>
        }
        meta={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            {part.critical && <CriticalMark hideLabel />}
            {`${part.features.length} feature${part.features.length === 1 ? '' : 's'}`}
          </span>
        }
      />
      <PanelBody>
        <Text as="p" tone="muted" variant="small" style={{ marginBottom: '16px' }}>
          {part.what}
        </Text>
        {part.features.length === 0 ? (
          <Text as="p" tone="faint" variant="small">
            No features mapped yet.
          </Text>
        ) : (
          <>
            <FeatureLinks basePath={basePath} features={part.features.slice(0, 3)} />
            {part.features.length > 3 && (
              <Text as="p" variant="small" tone="faint" style={{ marginTop: '4px' }}>
                +{part.features.length - 3} more
              </Text>
            )}
          </>
        )}
      </PanelBody>
    </Panel>
  );
}

export default function GlanceView({ owner, repo, glance, waiting, dashboard, answer }: Props) {
  const basePath = `/r/${owner}/${repo}`;

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      {waiting && (
        <Suspense fallback={null}>
          <WaitingStrip waiting={waiting} />
        </Suspense>
      )}
      {dashboard && (
        <Suspense fallback={<Text as="p" variant="small" tone="faint" style={{ marginBottom: '24px' }}>Loading what needs you…</Text>}>
          <Dashboard owner={owner} repo={repo} dashboard={dashboard} answer={answer} />
        </Suspense>
      )}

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

      {/* Flows first: what users can do (D-145-4). Surfaces and their features are one step deeper. */}
      {glance.flows.length > 0 && (
        <section id="flows" aria-labelledby="flows-title" style={{ marginBottom: '40px' }}>
          <Text as="h2" id="flows-title" variant="heading" style={{ marginBottom: '16px' }}>
            Flows
          </Text>
          <CardGrid>
            {glance.flows.map((flow) => (
              <PartCard key={flow.id} href={`${basePath}/fl/${flow.id}`} basePath={basePath} part={flow} />
            ))}
          </CardGrid>
        </section>
      )}


      {/* Internal features: not a step of any flow (D-145-4). */}
      {glance.internal.length > 0 && (
        <section id="behind-the-scenes" aria-labelledby="behind-the-scenes-title" style={{ marginTop: '40px' }}>
          <Text as="h2" id="behind-the-scenes-title" variant="heading" style={{ marginBottom: '16px' }}>
            Behind the scenes
          </Text>
          <Panel>
            <PanelBody>
              <FeatureLinks basePath={basePath} features={glance.internal} />
            </PanelBody>
          </Panel>
        </section>
      )}

    </main>
  );
}
