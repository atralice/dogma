'use client';

import Link from 'next/link';
import { Suspense, use } from 'react';
import { ActivityCalendar, CriticalMark, Disclosure, Panel, PanelBody, PanelHeader, Text, TrendChart } from '@appmap/ui';
import type { GlanceView as GlanceViewType } from '@/lib/glance';
import type { ActivityDay, GlanceHistory, GlanceTotals } from '@/lib/glance-history';
import type { WaitingStripView } from '@/lib/waiting';
import { WaitingStrip } from './WaitingStrip';
import { Dashboard } from './Dashboard';
import type { AnswerAction } from './BranchAnswer';
import type { DashboardView } from '@/lib/dashboard-service';

interface Props {
  owner: string;
  repo: string;
  glance: GlanceViewType;
  /** The numbers at the map changes. Null or rejected: no trend charts. */
  history: Promise<GlanceHistory | null>;
  /** Commits per day for the last year. Null or rejected: no calendar. */
  activity: Promise<ActivityDay[] | null>;
  /** Waiting on you, live from GitHub. Left out: no strip. */
  waiting?: Promise<WaitingStripView | null>;
  /** Needs you and What changed. Left out: none. */
  dashboard?: Promise<DashboardView | null>;
  /** Posts an answer on a branch (a server action). */
  answer?: AnswerAction;
}

/** How one number changed over the map changes: a chart, and the change since the first one. */
function Trend({ history, label, field }: { history: Promise<GlanceHistory | null>; label: string; field: keyof GlanceTotals }) {
  const points = use(history)?.points ?? [];
  if (points.length < 2) return null;
  const values = points.map(p => p.totals[field]);
  const delta = values[values.length - 1] - values[0];
  return (
    <>
      <Text variant="small" tone="faint" title={`Change since ${points[0].at.slice(0, 10)}`} style={{ marginLeft: '8px' }}>
        {delta > 0 ? `+${delta}` : delta === 0 ? '±0' : `${delta}`}
      </Text>
      <TrendChart label={label} points={points.map(p => ({ at: p.at, value: p.totals[field] }))} style={{ marginTop: '12px' }} />
    </>
  );
}

function Total({ label, value, field, history }: { label: string; value: number; field: keyof GlanceTotals; history: Promise<GlanceHistory | null> }) {
  return (
    <Panel style={{ padding: '16px' }}>
      <Text as="div" variant="small" tone="muted">{label}</Text>
      <div style={{ marginTop: '4px' }}>
        <Text variant="heading" style={{ fontSize: '24px' }}>
          {value}
        </Text>
        <Suspense fallback={null}>
          <Trend history={history} label={label} field={field} />
        </Suspense>
      </div>
    </Panel>
  );
}

/** The GitHub-style calendar of commits. Nothing while it loads or when GitHub has no numbers. */
function Activity({ activity }: { activity: Promise<ActivityDay[] | null> }) {
  const days = use(activity);
  if (!days?.length) return null;
  return (
    <Panel style={{ padding: '16px', marginTop: '16px' }}>
      <Text as="h3" variant="small" tone="muted" style={{ marginBottom: '12px' }}>
        Commits on the default branch
      </Text>
      <ActivityCalendar days={days} cellSize={14} />
    </Panel>
  );
}

const TOTALS: Array<[keyof GlanceTotals, string]> = [
  ['surfaces', 'Surfaces'],
  ['features', 'Features'],
  ['modules', 'Modules'],
  ['critical', 'Critical'],
  ['decisions', 'Decisions'],
];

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

export default function GlanceView({ owner, repo, glance, history, activity, waiting, dashboard, answer }: Props) {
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
          <CardGrid>
            {glance.surfaces.map((surface) => (
              <PartCard key={surface.id} href={`${basePath}/s/${surface.id}`} basePath={basePath} part={surface} />
            ))}
          </CardGrid>
        )}
      </section>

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

      {/* Pulse: the numbers, below the main content, since they mean little on their own. */}
      <section id="pulse" aria-labelledby="pulse-title" style={{ marginTop: '40px' }}>
        <Text as="h2" id="pulse-title" variant="heading" style={{ marginBottom: '16px' }}>
          Pulse
        </Text>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px' }}>
          {TOTALS.map(([field, label]) => (
            <Total key={field} label={label} value={glance.totals[field]} field={field} history={history} />
          ))}
        </div>
        <Suspense fallback={null}>
          <Activity activity={activity} />
        </Suspense>
      </section>
    </main>
  );
}
