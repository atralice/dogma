'use client';

import { useState, useEffect } from 'react';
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
import { getWhoOwns } from '@/lib/actions';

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
  initialSubject?: string;
  initialWhoOwnsResult?: CopyResult | null;
}

interface CopyResult {
  markdown: string;
  json: any;
}

export default function ControlView({ owner, repo, mapData, initialSubject, initialWhoOwnsResult }: Props) {
  const router = useRouter();
  const [selectedSubject, setSelectedSubject] = useState<string | null>(initialSubject || null);
  const [whoOwnsResult, setWhoOwnsResult] = useState<CopyResult | null>(initialWhoOwnsResult || null);
  const [loading, setLoading] = useState(false);

  // Update selection when initial subject changes
  useEffect(() => {
    if (initialSubject && initialSubject !== selectedSubject) {
      setSelectedSubject(initialSubject);
      setWhoOwnsResult(initialWhoOwnsResult || null);
    }
  }, [initialSubject, initialWhoOwnsResult]);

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

  const handleSubjectClick = async (subject: string) => {
    setSelectedSubject(subject);
    setWhoOwnsResult(null);
    setLoading(true);
    router.push(`/r/${owner}/${repo}/control?subject=${encodeURIComponent(subject)}`);
    try {
      const result = await getWhoOwns(owner, repo, subject);
      setWhoOwnsResult(result);
    } catch (error) {
      console.error('Failed to load ownership:', error);
    } finally {
      setLoading(false);
    }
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
                <Text as="p" tone="muted">Select an item to view ownership details.</Text>
              </PanelBody>
            </Panel>
          ) : (
            <Panel>
              <PanelHeader title="Ownership" meta={<SubjectId subject={selectedSubject} />} />
              <PanelBody>
                {loading && <Text as="p" tone="muted">Loading ownership data...</Text>}
                {whoOwnsResult && (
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
