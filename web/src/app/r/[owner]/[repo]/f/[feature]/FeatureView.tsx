'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Callout, Panel, PanelBody, PanelHeader, Text, KeyValue, type KeyValueItem, CriticalMark, InlineCode, Button, Modal, CodeBlock, Tag, SubjectId, Breadcrumb, TextLink, OwnerList } from '@appmap/ui';
import type { FeatureView as FeatureViewType } from '@/lib/glance';
import { packFeature } from '@/lib/actions';
import { DecisionItem } from '../../DecisionItem';
import { E2ETests } from '../../E2ETests';
import { E2ETabs } from '../../E2ETabs';
import { FeatureActions } from './FeatureActions';

const LEVELS = [
  { level: 'feature', title: 'This feature' },
  { level: 'zone', title: 'Its code zones' },
  { level: 'surface', title: 'Its surface' },
  { level: 'global', title: 'Whole app' },
] as const;

interface Props {
  owner: string;
  repo: string;
  feature: FeatureViewType;
  appName?: string;
}

export default function FeatureView({ owner, repo, feature, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const [packOpen, setPackOpen] = useState(false);
  const [packData, setPackData] = useState<{ json: any; markdown: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [packError, setPackError] = useState(false);

  const repoLabel = appName || `${owner}/${repo}`;

  const handleCopyPack = async () => {
    setLoading(true);
    setPackError(false);
    try {
      const result = await packFeature(owner, repo, `feature:${feature.id}`);
      setPackData(result);
      setPackOpen(true);
    } catch (error) {
      console.error('Failed to load pack:', error);
      // Next hides server-action error messages in production, so the note does not repeat them.
      setPackError(true);
    } finally {
      setLoading(false);
    }
  };

  const items: KeyValueItem[] = [
    { term: 'ID', value: <InlineCode>{`feature:${feature.id}`}</InlineCode> },
    { term: 'Surface', value: (
      <TextLink as={Link} href={`${basePath}/s/${feature.surfaceId}`}>
        {feature.surfaceTitle}
      </TextLink>
    )},
    { term: 'Description', value: feature.what || 'No description yet' },
    { term: 'Reach', value: feature.reach || <Text tone="muted">No reach recorded</Text> },
    {
      term: 'Entry',
      value: feature.entry.length > 0
        ? feature.entry.map((path) => <InlineCode key={path}>{path}</InlineCode>)
        : <Text tone="muted">No entry recorded</Text>,
    },
    {
      term: 'Control',
      value: (
        <>
          {feature.control.critical && <CriticalMark hideLabel />}
          <Text>{feature.control.line}</Text>
        </>
      ),
    },
    {
      term: 'Flows',
      value: feature.groupings.flows.length > 0
        ? feature.groupings.flows.map((f) => (
            <TextLink key={f.id} as={Link} href={`${basePath}/fl/${f.id}`} style={{ marginRight: '12px' }}>
              {f.title} (step {f.step} of {f.steps}{f.optional ? ', optional' : ''})
            </TextLink>
          ))
        : <Text tone="muted">In no flow</Text>,
    },
    {
      term: 'Roles',
      value: feature.groupings.roles.length > 0
        ? feature.groupings.roles.map((r) => (
            <TextLink key={r.id} as={Link} href={`${basePath}/ro/${r.id}`} style={{ marginRight: '12px' }}>
              {r.title}
            </TextLink>
          ))
        : <Text tone="muted">No role recorded</Text>,
    },
    { term: 'Apps', value: feature.groupings.apps.length > 0 ? feature.groupings.apps.map((a) => a.title).join(', ') : <Text tone="muted">No app recorded</Text> },
    { term: 'E2E tests', value: <E2ETests e2e={feature.e2e} /> },
    { term: 'Owners', value: <OwnerList people={feature.owners} showRoles /> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Breadcrumb
        linkAs={Link}
        style={{ marginBottom: '16px' }}
        items={[{ label: repoLabel, href: basePath }, { label: 'Surfaces', href: `${basePath}#surfaces` }, { label: feature.surfaceTitle, href: `${basePath}/s/${feature.surfaceId}` }, { label: feature.title }]}
      />

      {/* Feature header */}
      <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
        <div>
          <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
            {feature.title}
          </Text>
        </div>
        <Button size="sm" variant="secondary" onClick={handleCopyPack} disabled={loading}>
          {loading ? 'Loading...' : 'Copy agent pack'}
        </Button>
      </div>

      <E2ETabs basePath={basePath} kind="feature" id={feature.id} current="overview" gap={feature.e2e.gap} />

      {packError && (
        <Callout tone="crit" title="Couldn't build the agent pack" role="alert" style={{ marginBottom: '24px' }}>
          AppMap could not read the map or build the pack. Try again in a moment.
        </Callout>
      )}

      <FeatureActions feature={feature} repo={`${owner}/${repo}`} name={appName} />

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

      {/* Every decision that applies, narrowest first. Each shows who answered it, or who it waits for. */}
      <Panel>
        <PanelHeader title="Related decisions" meta={feature.decisions.length} />
        <PanelBody>
          {feature.decisions.length === 0 ? (
            <Text tone="muted">No decision applies to this feature yet.</Text>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {LEVELS.map(({ level, title }) => {
                const list = feature.decisions.filter((d) => d.level === level);
                if (list.length === 0) return null;
                return (
                  <section key={level} aria-label={`Decisions: ${title}`}>
                    <Text variant="label" as="p" style={{ marginBottom: '4px' }}>{title} · {list.length}</Text>
                    {list.map((d) => (
                      <DecisionItem key={d.uid} d={d} showScope={level !== 'global'} />
                    ))}
                  </section>
                );
              })}
            </div>
          )}
        </PanelBody>
      </Panel>
    </main>
  );
}
