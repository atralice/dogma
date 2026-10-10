'use client';

import Link from 'next/link';
import { Breadcrumb, Callout, CriticalMark, DataTable, InlineCode, KeyValue, List, ListItem, Panel, PanelBody, PanelHeader, Text, TextLink, type Column } from '@appmap/ui';
import type { E2EFeatureRow, E2ETabView } from '@/lib/e2e-dashboard';
import { E2ETests } from './E2ETests';
import { PromptActions } from './PromptActions';
import { E2ETabs, ROUTES } from './E2ETabs';

interface Props {
  owner: string;
  repo: string;
  view: E2ETabView;
  appName?: string;
}

const NOUN = { feature: 'feature', surface: 'surface', module: 'module', flow: 'flow' } as const;

/** Feature, Critical and E2E tests columns. On a module's own tab, "uses critical module <this module>" says nothing new: pass it as `module`. */
export function featureColumns(basePath: string, module?: string): Column<E2EFeatureRow>[] {
  return [
    { key: 'title', header: 'Feature', render: (f) => <TextLink as={Link} href={`${basePath}/f/${f.id}/e2e`}>{f.title}</TextLink> },
    {
      key: 'critical',
      header: 'Critical',
      render: (f) => {
        const via = f.viaModules.filter((z) => z !== module);
        return f.critical ? <CriticalMark />
          : via.length ? <Text variant="small" tone="muted">Uses critical module {via.join(', ')}</Text>
          : <Text variant="small" tone="faint">—</Text>;
      },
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
          <Text variant="small" tone={f.gap ? 'crit' : 'faint'}>None</Text>
        ),
    },
  ];
}

/** The E2E tests tab of a feature, a surface or a module. */
export default function E2ETab({ owner, repo, view, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const repoCrumb = { label: appName || `${owner}/${repo}`, href: basePath };
  const own = { label: view.title, href: `${basePath}/${ROUTES[view.kind]}/${view.id}` };
  const crumbs =
    view.kind === 'module' ? [repoCrumb, { label: 'Implementation', href: `${basePath}/implementation` }, own]
    : view.kind === 'flow' ? [repoCrumb, { label: 'Flows', href: `${basePath}/map` }, own]
    : view.kind === 'surface' ? [repoCrumb, { label: 'Surfaces', href: `${basePath}#surfaces` }, own]
    : [repoCrumb, { label: 'Surfaces', href: `${basePath}#surfaces` }, { label: view.surface!.title, href: `${basePath}/s/${view.surface!.id}` }, own];
  const anyTests = view.tests.length > 0;

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Breadcrumb linkAs={Link} style={{ marginBottom: '16px' }} items={[...crumbs, { label: 'E2E tests' }]} />
      <Text as="h1" variant="title" style={{ marginBottom: '16px' }}>
        {view.title}
      </Text>
      <E2ETabs basePath={basePath} kind={view.kind} id={view.id} current="e2e" gap={view.e2e.gap} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <Panel>
          <PanelHeader title="E2E tests" meta={view.tests.length} />
          <PanelBody>
            <KeyValue
              items={[
                { term: 'Status', value: <E2ETests e2e={{ ...view.e2e, tests: [] }} /> },
                {
                  term: 'Control',
                  value: (
                    <>
                      {view.control.critical && <CriticalMark hideLabel />}
                      <Text>{view.control.line}</Text>
                    </>
                  ),
                },
              ]}
            />
            {anyTests && (
              <List aria-label="Test files" style={{ marginTop: '16px' }}>
                {view.tests.map((t) => (
                  <ListItem
                    key={t.file}
                    title={<InlineCode>{t.file}</InlineCode>}
                    sub={[
                      view.kind === 'feature'
                        ? t.checks.length ? `Also checks ${t.checks.map((f) => f.title).join(', ')}` : 'Checks only this feature'
                        : `Checks ${t.checks.map((f) => f.title).join(', ')}`,
                      t.flows.length ? `Listed by flow ${t.flows.map((f) => f.title).join(', ')}` : '',
                    ].filter(Boolean).join('. ')}
                  />
                ))}
              </List>
            )}
            <Text as="p" variant="small" tone="muted" style={{ marginTop: '16px' }}>
              {view.kind === 'feature'
                ? "The map lists these files in the feature's "
                : view.kind === 'flow'
                  ? 'A flow lists the tests that walk it in its '
                  : `A ${NOUN[view.kind]} has e2e tests when its features list them in `}
              <InlineCode>tests</InlineCode>
              {view.kind === 'flow' ? ': they check each step. A step can also list its own. ' : view.kind === 'feature' ? ', or a flow it is a step of lists them. ' : ', or a flow they are steps of does. '}
              AppMap does not run them.
            </Text>
          </PanelBody>
        </Panel>

        {view.kind !== 'feature' && (
          <Panel style={{ overflowX: 'auto' }}>
            <PanelHeader title="Features" meta={view.features.length} />
            {view.features.length === 0 ? (
              <PanelBody>
                <Text tone="muted">No feature in the map uses this {NOUN[view.kind]}.</Text>
              </PanelBody>
            ) : (
              <DataTable
                aria-label={`E2E tests by feature in this ${NOUN[view.kind]}`}
                columns={featureColumns(basePath, view.kind === 'module' ? view.id : undefined)}
                rows={view.features}
                getRowKey={(f) => f.id}
                isRowAtRisk={(f) => f.gap}
              />
            )}
          </Panel>
        )}

        <Panel>
          <PanelHeader title={anyTests ? 'Add more e2e tests' : 'Add e2e tests'} />
          <PanelBody>
            {view.e2e.gap && (
              <Callout tone="crit" title="Critical, with no e2e tests" style={{ marginBottom: '16px' }}>
                Nothing checks this {NOUN[view.kind]} end to end. Keep it until it has e2e tests.
              </Callout>
            )}
            <Text as="p" tone="muted" style={{ marginBottom: '12px' }}>
              An agent writes the tests with the repo's e2e runner, lists them in the map, and opens a pull request with proof. You review and merge.
              {view.kind !== 'feature' && ` The prompt names each feature here that has no e2e tests.`}
            </Text>
            <PromptActions repo={`${owner}/${repo}`} prompt={view.prompt} primary={!anyTests} />
          </PanelBody>
        </Panel>

        <TextLink as={Link} href={`${basePath}/control/e2e`}>
          E2E tests for the whole app →
        </TextLink>
      </div>
    </main>
  );
}
