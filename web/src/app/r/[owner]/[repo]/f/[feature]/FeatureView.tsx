'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, KeyValue, type KeyValueItem, CriticalMark, InlineCode, Tag, Breadcrumb, OwnerList } from '@appmap/ui';
import { DECISION_LEVELS, type FeatureView as FeatureViewType } from '@/lib/glance';
import { DecisionItem } from '../../DecisionItem';
import { flowSteps, Tags } from '../../GroupView';
import { FeatureActions } from './FeatureActions';
import { FeatureChanges } from './FeatureChanges';
import { useInvited } from '../../RepoLinks';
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
  // An invited person sees no code, no GitHub links and no prompts for an agent they do not have (D-172-1).
  const invited = useInvited();
  const repoLabel = appName || `${owner}/${repo}`;

  const items: KeyValueItem[] = [
    { term: 'ID', value: <InlineCode>{`feature:${feature.id}`}</InlineCode> },
    { term: 'Surface', value: <Text>{feature.surfaceTitle}</Text> },
    { term: 'Description', value: feature.what || 'No description yet' },
    { term: 'Reach', value: feature.reach || <Text tone="muted">No reach recorded</Text> },
    ...(invited ? [] : [{
      term: 'Entry',
      value: feature.entry.length > 0
        ? feature.entry.map((path) => <InlineCode key={path}>{path}</InlineCode>)
        : <Text tone="muted">No entry recorded</Text>,
    }]),
    {
      term: 'Control',
      value: (
        <>
          {feature.control.critical && <CriticalMark hideLabel />}
          <Text>{feature.control.line}</Text>
        </>
      ),
    },
    { term: 'Flows', value: <Tags href={`${basePath}/fl`} items={flowSteps(feature.groupings.flows)} none="In no flow" /> },
    { term: 'Roles', value: <Tags items={feature.groupings.roles} none="No role recorded" /> },
    { term: 'Apps', value: feature.groupings.apps.length > 0 ? feature.groupings.apps.map((a) => a.title).join(', ') : <Text tone="muted">No app recorded</Text> },
    { term: 'Owners', value: <OwnerList people={feature.owners} showRoles /> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Breadcrumb
        linkAs={Link}
        style={{ marginBottom: '16px' }}
        items={[{ label: repoLabel, href: basePath }, { label: feature.title }]}
      />

      {/* Feature header */}
      <div style={{ marginBottom: '16px' }}>
        <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
          {feature.title}
        </Text>
      </div>

      {!invited && <FeatureActions feature={feature} repo={`${owner}/${repo}`} name={appName} actor={actor} today={today} />}

      {/* Details */}
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody>
          <KeyValue items={items} />
        </PanelBody>
      </Panel>

      {changes !== undefined && !invited && <FeatureChanges owner={owner} repo={repo} changes={changes} />}

      {/* Modules */}
      {feature.modules.length > 0 && !invited && (
        <Panel style={{ marginBottom: '24px' }}>
          <PanelHeader title="Modules" meta={feature.modules.length} />
          <PanelBody>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {feature.modules.map((module) => (
                <Tag key={module.id}>{module.title}</Tag>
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
