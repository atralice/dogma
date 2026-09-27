'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Panel, 
  PanelBody, 
  PanelHeader, 
  Text, 
  List, 
  ListItem, 
  Criticality,
  SubjectId,
  CodeBlock,
  Button,
} from '@appmap/ui';
import type { Surface, Feature, Zone, CriticalityEntry, OwnershipEntry } from '@appmap/core';

interface MapData {
  surfaces: Surface[];
  features: Feature[];
  zones: Zone[];
  ownership: OwnershipEntry[];
  criticality: CriticalityEntry[];
}

interface Props {
  owner: string;
  repo: string;
  mapData: MapData;
  selectedSubject: string | null;
  whoOwnsResult: { markdown: string; json: any } | null;
  subjectError: string | null;
}

export default function ControlView({ owner, repo, mapData, selectedSubject, whoOwnsResult, subjectError }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const titleFor = (subject: string) => {
    const [type, id] = subject.split(':');
    const entity =
      type === 'feature' ? mapData.features.find(f => f.id === id)
      : type === 'surface' ? mapData.surfaces.find(s => s.id === id)
      : type === 'zone' ? mapData.zones.find(z => z.id === id)
      : undefined;
    return entity?.title || id;
  };

  const getCriticality = (subject: string) => {
    return mapData.criticality.find(c => c.subject === subject);
  };

  const handleSubjectClick = (subject: string) => {
    startTransition(() => {
      router.push(`/r/${owner}/${repo}/control?subject=${encodeURIComponent(subject)}`);
    });
  };

  const criticals = mapData.criticality.filter(c => c.level === 'critical');

  return (
    <main style={{ maxWidth: '1400px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '24px' }}>
        Control
      </Text>

      <div style={{ display: 'grid', gridTemplateColumns: '300px minmax(0, 1fr)', gap: '24px', alignItems: 'start' }}>
        {/* Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <Panel>
            <PanelHeader title="Critical Items" meta={criticals.length} />
            <PanelBody>
              <List aria-label="Critical items">
                {criticals.map(crit => (
                  <ListItem
                    key={crit.subject}
                    title={titleFor(crit.subject)}
                    sub={<SubjectId subject={crit.subject} />}
                    meta={<Criticality level="critical" hideLabel />}
                    selected={selectedSubject === crit.subject}
                    onClick={() => handleSubjectClick(crit.subject)}
                  />
                ))}
              </List>
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="All Ownership" meta={mapData.ownership.length} />
            <PanelBody>
              <List aria-label="All ownership">
                {mapData.ownership.map(own => (
                  <ListItem
                    key={own.subject}
                    title={titleFor(own.subject)}
                    sub={own.owners.join(', ')}
                    meta={getCriticality(own.subject)?.level === 'critical' && <Criticality level="critical" hideLabel />}
                    selected={selectedSubject === own.subject}
                    onClick={() => handleSubjectClick(own.subject)}
                  />
                ))}
              </List>
            </PanelBody>
          </Panel>
        </div>

        {/* Detail */}
        <div>
          {!selectedSubject ? (
            <Panel>
              <PanelHeader title="Ownership & Criticality" />
              <PanelBody>
                {subjectError ? (
                  <Text as="p" tone="muted">{subjectError}</Text>
                ) : (
                  <Text as="p" tone="muted">Select an item to view ownership details.</Text>
                )}
              </PanelBody>
            </Panel>
          ) : (
            <Panel>
              <PanelHeader title="Ownership" meta={<SubjectId subject={selectedSubject} />} />
              <PanelBody>
                {isPending && <Text as="p" tone="muted">Loading...</Text>}
                {subjectError && <Text as="p" tone="muted">{subjectError}</Text>}
                {whoOwnsResult && !isPending && (
                  <div>
                    <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                      <Button 
                        size="sm" 
                        onClick={() => navigator.clipboard.writeText(whoOwnsResult.markdown)}
                      >
                        Copy whoowns
                      </Button>
                      <Button 
                        size="sm" 
                        onClick={() => navigator.clipboard.writeText(JSON.stringify(whoOwnsResult.json, null, 2))}
                      >
                        Copy JSON
                      </Button>
                    </div>
                    <CodeBlock prompt={null} style={{ maxHeight: '400px' }}>
                      {whoOwnsResult.markdown}
                    </CodeBlock>
                  </div>
                )}
              </PanelBody>
            </Panel>
          )}
        </div>
      </div>
    </main>
  );
}
