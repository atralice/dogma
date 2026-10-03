'use client';

import Link from 'next/link';
import { Breadcrumb, Callout, CriticalMark, InlineCode, KeyValue, List, ListItem, Panel, PanelBody, PanelHeader, Text, TextLink } from '@appmap/ui';
import type { FeatureE2EView } from '@/lib/e2e-dashboard';
import { E2ETests } from '../../../E2ETests';
import { PromptActions } from '../../../PromptActions';
import { FeatureTabs } from '../FeatureTabs';

interface Props {
  owner: string;
  repo: string;
  feature: FeatureE2EView;
  appName?: string;
}

export default function FeatureE2ETab({ owner, repo, feature, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const covered = feature.e2e.covered;

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Breadcrumb
        linkAs={Link}
        style={{ marginBottom: '16px' }}
        items={[
          { label: appName || `${owner}/${repo}`, href: basePath },
          { label: 'Surfaces', href: `${basePath}#surfaces` },
          { label: feature.surfaceTitle, href: `${basePath}/s/${feature.surfaceId}` },
          { label: feature.title, href: `${basePath}/f/${feature.id}` },
          { label: 'E2E tests' },
        ]}
      />
      <Text as="h1" variant="title" style={{ marginBottom: '16px' }}>
        {feature.title}
      </Text>
      <FeatureTabs basePath={basePath} id={feature.id} current="e2e" gap={feature.e2e.gap} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <Panel>
          <PanelHeader title="E2E tests" meta={feature.tests.length} />
          <PanelBody>
            <KeyValue
              items={[
                { term: 'Status', value: <E2ETests e2e={{ ...feature.e2e, tests: [] }} /> },
                {
                  term: 'Control',
                  value: (
                    <>
                      {feature.control.critical && <CriticalMark hideLabel />}
                      <Text>{feature.control.line}</Text>
                    </>
                  ),
                },
              ]}
            />
            {feature.tests.length > 0 && (
              <List aria-label="Test files" style={{ marginTop: '16px' }}>
                {feature.tests.map((t) => (
                  <ListItem
                    key={t.file}
                    title={<InlineCode>{t.file}</InlineCode>}
                    sub={t.alsoChecks.length ? `Also checks ${t.alsoChecks.map((f) => f.title).join(', ')}` : 'Checks only this feature'}
                  />
                ))}
              </List>
            )}
            <Text as="p" variant="small" tone="muted" style={{ marginTop: '16px' }}>
              The map lists these files in the feature's <InlineCode>tests</InlineCode>. AppMap does not run them.
            </Text>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title={covered ? 'Add more e2e tests' : 'Add e2e tests'} />
          <PanelBody>
            {feature.e2e.gap && (
              <Callout tone="crit" title="Critical, with no e2e tests" style={{ marginBottom: '16px' }}>
                Nothing checks this feature end to end. Keep it until it has e2e tests.
              </Callout>
            )}
            <Text as="p" tone="muted" style={{ marginBottom: '12px' }}>
              An agent writes the tests with the repo's e2e runner, lists them in the map, and opens a pull request with proof. You review and merge.
            </Text>
            <PromptActions repo={`${owner}/${repo}`} prompt={feature.prompt} primary={!covered} />
          </PanelBody>
        </Panel>

        <TextLink as={Link} href={`${basePath}/control/e2e`}>
          E2E tests for the whole app →
        </TextLink>
      </div>
    </main>
  );
}
