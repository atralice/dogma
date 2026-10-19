'use client';

import Link from 'next/link';
import { Panel, PanelBody, PanelHeader, Text, KeyValue, type KeyValueItem, CriticalMark, InlineCode, Breadcrumb, OwnerList, Tag } from '@appmap/ui';
import { DECISION_LEVELS, type FeatureView as FeatureViewType } from '@/lib/glance';
import { DecisionItem } from '../../DecisionItem';

interface Props {
  owner: string;
  repo: string;
  feature: FeatureViewType;
  appName?: string;
}

/** A feature's flows as tags: "Onboarding (step 2 of 6)". Flows have no page: the map shows them (D-181-1). */
const flowSteps = (flows: FeatureViewType['groupings']['flows']) =>
  flows.map((f) => ({ id: f.id, title: `${f.title} (step ${f.step} of ${f.steps}${f.optional ? ', optional' : ''})` }));

/** Plain tags: flows, roles and surfaces have no page (D-46, D-181-1). */
function Tags({ items, none }: { items: Array<{ id: string; title: string }>; none: string }) {
  if (items.length === 0) return <Text tone="muted">{none}</Text>;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px' }}>
      {items.map((x) => <Tag key={x.id}>{x.title}</Tag>)}
    </span>
  );
}

export default function FeatureView({ owner, repo, feature, appName }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  // Nobody sees code here: no files or modules (D-177-1), and no pull requests by module (D-181-3).
  const repoLabel = appName || `${owner}/${repo}`;

  const items: KeyValueItem[] = [
    { term: 'ID', value: <InlineCode>{`feature:${feature.id}`}</InlineCode> },
    { term: 'Surface', value: <Text>{feature.surfaceTitle}</Text> },
    { term: 'Description', value: feature.what || 'No description yet' },
    { term: 'Reach', value: feature.reach || <Text tone="muted">No reach recorded</Text> },
    {
      term: 'Control',
      value: (
        <>
          {feature.control.critical && <CriticalMark hideLabel />}
          <Text>{feature.control.line}</Text>
        </>
      ),
    },
    { term: 'Flows', value: <Tags items={flowSteps(feature.groupings.flows)} none="In no flow" /> },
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

      {/* Details */}
      <Panel style={{ marginBottom: '24px' }}>
        <PanelHeader title="Details" />
        <PanelBody>
          <KeyValue items={items} />
        </PanelBody>
      </Panel>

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
