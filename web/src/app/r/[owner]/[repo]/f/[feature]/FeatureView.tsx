'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Callout, Panel, PanelBody, PanelHeader, Text, KeyValue, type KeyValueItem, CriticalMark, InlineCode, Button, Modal, CodeBlock, Tag, SubjectId, Breadcrumb, TextLink, OwnerList } from '@appmap/ui';
import { DECISION_LEVELS, type FeatureView as FeatureViewType } from '@/lib/glance';
import { packFeature } from '@/lib/actions';
import { DecisionItem } from '../../DecisionItem';
import { E2ETests } from '../../E2ETests';
import { E2ETabs } from '../../E2ETabs';
import { flowSteps, Tags } from '../../GroupView';
import { FeatureActions } from './FeatureActions';
import { FeatureChanges } from './FeatureChanges';
import type { FeatureChanges as Changes } from '@/lib/db/feature-changes';
import type { EditActor as Requester } from '@/lib/map-edits';

interface Props {
  owner: string;
  repo: string;
  feature: FeatureViewType;
  appName?: string;
  /** Who is viewing: a person in the map answers the decisions they decide. */
  actor?: Requester | null;
  today: string;
  /** From the GitHub sync. Null: no database. Left out (the local preview): no Changes panel. */
  changes?: Changes | null;
}

export default function FeatureView({ owner, repo, feature, appName, actor = null, today, changes }: Props) {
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
    { term: 'Flows', value: <Tags basePath={basePath} route="fl" items={flowSteps(feature.groupings.flows)} none="In no flow" /> },
    { term: 'Roles', value: <Tags basePath={basePath} route="ro" items={feature.groupings.roles} none="No role recorded" /> },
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

      <FeatureActions feature={feature} repo={`${owner}/${repo}`} name={appName} actor={actor} today={today} />

      {/* Details */}
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody>
          <KeyValue items={items} />
        </PanelBody>
      </Panel>

      {changes !== undefined && <FeatureChanges owner={owner} repo={repo} changes={changes} />}

      {/* Modules */}
      {feature.modules.length > 0 && (
        <Panel style={{ marginBottom: '24px' }}>
          <PanelHeader title="Modules" meta={feature.modules.length} />
          <PanelBody>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {feature.modules.map((module) => (
                <Link 
                  key={module.id} 
                  href={`${basePath}/m/${module.id}`}
                  style={{ textDecoration: 'none' }}
                >
                  <Tag>{module.title}</Tag>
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
              {DECISION_LEVELS.map(({ level, title }) => {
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
