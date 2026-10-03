'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Panel,
  PanelBody,
  PanelHeader,
  Text,
  List,
  ListItem,
  CriticalMark,
  InlineCode,
  Tag,
  DataTable,
  Readout,
  ReadoutStrip,
  TextLink,
  Button,
  type Column,
} from '@appmap/ui';
import type { E2ECoverageRow, E2EDashboard, E2EFeatureRow } from '@/lib/e2e-dashboard';
import { ControlTabs } from '../ControlTabs';
import { PromptActions } from '../../PromptActions';

interface Props {
  owner: string;
  repo: string;
  e2e: E2EDashboard;
}

const ROUTES: Record<string, string> = { surface: 's', feature: 'f', zone: 'z' };

/** "2 of 11", with a crit tone for a critical row that has none. */
function Count({ row }: { row: E2ECoverageRow }) {
  if (row.features === 0) return <Text variant="small" tone="faint">No features</Text>;
  return (
    <Text variant="small" tone={row.covered === 0 && row.critical ? 'crit' : row.covered === 0 ? 'muted' : undefined}>
      {row.covered} of {row.features}
    </Text>
  );
}

/** A critical part or zone with no e2e tests, and the call to action that hands it to an agent. */
function GapRow({ repo, gap, href, prompt }: { repo: string; gap: { subject: string; title: string }; href?: string; prompt?: string }) {
  const [open, setOpen] = useState(false);
  const kind = gap.subject.split(':', 1)[0];
  return (
    <li style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingBlock: '12px', borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)' }}>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', flexDirection: 'column', gap: '2px' }}>
          {href ? <TextLink as={Link} href={href}>{gap.title}</TextLink> : <Text>{gap.title}</Text>}
          <Text variant="small" tone="muted">{kind} · critical, with no e2e tests</Text>
        </span>
        <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
          <Tag tone="crit">no e2e tests</Tag>
          {prompt && (
            <Button size="sm" variant={open ? 'ghost' : 'primary'} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? 'Hide' : 'Add e2e tests'}
            </Button>
          )}
        </span>
      </div>
      {open && prompt && <PromptActions repo={repo} prompt={prompt} />}
    </li>
  );
}

export default function E2EDashboardView({ owner, repo, e2e }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const href = (subject: string) => {
    const [kind, id] = subject.split(':', 2);
    // A feature opens on its own E2E tests tab.
    return ROUTES[kind] ? `${basePath}/${ROUTES[kind]}/${id}${kind === 'feature' ? '/e2e' : ''}` : undefined;
  };

  const coverageColumns = (kind: 'surface' | 'zone'): Column<E2ECoverageRow>[] => [
    {
      key: 'title',
      header: kind === 'surface' ? 'Surface' : 'Zone',
      render: (r) => (
        <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
          <TextLink as={Link} href={`${basePath}/${ROUTES[kind]}/${r.id}`}>{r.title}</TextLink>
          {r.critical && <CriticalMark hideLabel />}
        </span>
      ),
    },
    { key: 'covered', header: 'Features with e2e tests', align: 'end', render: (r) => <Count row={r} /> },
  ];

  const featureColumns: Column<E2EFeatureRow>[] = [
    { key: 'title', header: 'Feature', render: (f) => <TextLink as={Link} href={`${basePath}/f/${f.id}/e2e`}>{f.title}</TextLink> },
    { key: 'surface', header: 'Surface', render: (f) => <Text tone="muted">{f.surfaceTitle}</Text> },
    {
      key: 'critical',
      header: 'Critical',
      render: (f) =>
        f.critical ? <CriticalMark />
        : f.viaZones.length ? <Text variant="small" tone="muted">Uses critical zone {f.viaZones.join(', ')}</Text>
        : <Text variant="small" tone="faint">—</Text>,
    },
    {
      key: 'tests',
      header: 'E2E tests',
      render: (f) =>
        f.tests.length ? (
          <span style={{ display: 'inline-flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
            {f.tests.map((t) => <InlineCode key={t}>{t}</InlineCode>)}
          </span>
        ) : (
          <Text variant="small" tone={f.critical ? 'crit' : 'faint'}>None</Text>
        ),
    },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '16px' }}>
        Control
      </Text>
      <ControlTabs owner={owner} repo={repo} current="e2e" gaps={e2e.gaps.length} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <Text as="p" tone="muted">
          Which parts of the app e2e tests check, from the <InlineCode>tests</InlineCode> files that features list in the map. AppMap does not run the tests. A critical part or zone with no e2e tests is a reason to keep it.
        </Text>

        <ReadoutStrip aria-label="E2E coverage">
          <Readout
            label="Features with e2e tests"
            value={e2e.covered}
            unit={`/ ${e2e.features}`}
            segments={[
              { value: e2e.covered, tone: 'confirmed', label: `${e2e.covered} with e2e tests` },
              { value: e2e.features - e2e.covered, tone: 'neutral', label: `${e2e.features - e2e.covered} with none` },
            ]}
          />
          <Readout label="Critical, with no e2e tests" value={e2e.gaps.length} tone={e2e.gaps.length ? 'crit' : 'default'} />
          <Readout label="Test files" value={e2e.testFiles} />
          <Readout
            label="Zones with e2e tests"
            value={e2e.zones.filter((z) => z.covered > 0).length}
            unit={`/ ${e2e.zones.length}`}
          />
        </ReadoutStrip>

        <Panel>
          <PanelHeader title="Critical, with no e2e tests" meta={e2e.gaps.length} />
          <PanelBody>
            {e2e.gaps.length === 0 ? (
              <Text tone="muted">Every critical part and zone has e2e tests.</Text>
            ) : (
              <ul aria-label="Critical, with no e2e tests" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
                {e2e.gaps.map((gap) => (
                  <GapRow key={gap.subject} repo={`${owner}/${repo}`} gap={gap} href={href(gap.subject)} prompt={e2e.gapPrompts[gap.subject]} />
                ))}
              </ul>
            )}
          </PanelBody>
        </Panel>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', alignItems: 'flex-start' }}>
          <Panel style={{ flex: '1 1 360px', minWidth: 0 }}>
            <PanelHeader title="By surface" meta={e2e.surfaces.length} />
            <DataTable aria-label="E2E coverage by surface" columns={coverageColumns('surface')} rows={e2e.surfaces} getRowKey={(r) => r.id} />
          </Panel>
          <Panel style={{ flex: '1 1 360px', minWidth: 0 }}>
            <PanelHeader title="By zone" meta={e2e.zones.length} />
            <DataTable
              aria-label="E2E coverage by zone"
              columns={coverageColumns('zone')}
              rows={e2e.zones}
              getRowKey={(r) => r.id}
              isRowAtRisk={(r) => r.critical && r.covered === 0}
            />
          </Panel>
        </div>

        <Panel>
          <PanelHeader title="Test files" meta={e2e.tests.length} />
          <PanelBody>
            {e2e.tests.length === 0 ? (
              <Text tone="muted">No feature lists e2e tests yet. Add the test files to a feature's tests in the map.</Text>
            ) : (
              <List aria-label="Test files">
                {e2e.tests.map((t) => (
                  <ListItem key={t.file} title={<InlineCode>{t.file}</InlineCode>} sub={`Checks ${t.features.map((f) => f.title).join(', ')}`} />
                ))}
              </List>
            )}
          </PanelBody>
        </Panel>

        <Panel style={{ overflowX: 'auto' }}>
          <PanelHeader title="Features" meta={e2e.featureRows.length} />
          <DataTable
            aria-label="E2E tests by feature"
            columns={featureColumns}
            rows={e2e.featureRows}
            getRowKey={(f) => f.id}
            isRowAtRisk={(f) => f.critical && f.tests.length === 0}
          />
        </Panel>
      </div>
    </main>
  );
}
