'use client';

import { useState } from 'react';
import { packFeature, getWhoOwns } from '@/lib/actions';
import type { Surface, Feature, Zone, CriticalityEntry, OwnershipEntry, LoadError } from '@appmap/core';
import { Tabs, Panel, PanelBody, Button, Text, CodeBlock, Tag, type TabItem } from '@appmap/ui';

interface MapData {
  config: any;
  surfaces: Surface[];
  features: Feature[];
  zones: Zone[];
  decisions: any[];
  ownership: OwnershipEntry[];
  criticality: CriticalityEntry[];
  errors?: LoadError[];
}

type TabId = 'product' | 'implementation' | 'control';

export default function MapView({ owner, repo, mapData }: { owner: string; repo: string; mapData: MapData }) {
  const [activeTab, setActiveTab] = useState<TabId>('product');
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [packResult, setPackResult] = useState<{ markdown: string; json: any } | null>(null);
  const [whoOwnsResult, setWhoOwnsResult] = useState<{ markdown: string; json: any } | null>(null);
  const [loading, setLoading] = useState(false);

  const handleFeatureClick = async (feature: Feature) => {
    setSelectedItem({ type: 'feature', data: feature });
    setPackResult(null);
    setWhoOwnsResult(null);
    setLoading(true);
    try {
      const result = await packFeature(owner, repo, `feature:${feature.id}`);
      setPackResult(result);
    } catch (error) {
      console.error('Failed to pack feature:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSurfaceClick = async (surface: Surface) => {
    setSelectedItem({ type: 'surface', data: surface });
    setPackResult(null);
    setWhoOwnsResult(null);
  };

  const handleZoneClick = async (zone: Zone) => {
    setSelectedItem({ type: 'zone', data: zone });
    setPackResult(null);
    setWhoOwnsResult(null);
  };

  const handleSubjectClick = async (subject: string) => {
    setSelectedItem({ type: 'subject', subject });
    setPackResult(null);
    setWhoOwnsResult(null);
    setLoading(true);
    try {
      const result = await getWhoOwns(owner, repo, subject);
      setWhoOwnsResult(result);
    } catch (error) {
      console.error('Failed to get whoowns:', error);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const getCriticality = (subject: string) => {
    return mapData.criticality.find(c => c.subject === subject);
  };

  const getOwnership = (subject: string) => {
    return mapData.ownership.find(o => o.subject === subject);
  };

  const criticals = mapData.criticality.filter(c => c.level === 'critical');

  const tabs: TabItem<TabId>[] = [
    { id: 'product', label: 'Product' },
    { id: 'implementation', label: 'Implementation' },
    { id: 'control', label: 'Control' },
  ];

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '32px 24px' }}>
      {mapData.errors && mapData.errors.length > 0 && (
        <div style={{
          padding: '16px',
          borderRadius: '4px',
          backgroundColor: 'rgba(242, 193, 78, 0.12)',
          borderLeft: '3px solid #f2c14e',
          marginBottom: '24px'
        }}>
          <Text variant="heading" tone="accent" style={{ marginBottom: '8px' }}>⚠️ Validation Warnings</Text>
          <ul style={{ margin: 0, paddingLeft: '20px' }}>
            {mapData.errors.map((err, i) => (
              <li key={i} style={{ marginBottom: '4px' }}>
                <Text variant="body">
                  <Text as="strong">{err.file}</Text>: {err.error}
                </Text>
              </li>
            ))}
          </ul>
        </div>
      )}
      
      <Tabs items={tabs} value={activeTab} onChange={setActiveTab} style={{ marginBottom: '24px' }} />

      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '24px' }}>
        <div>
          <Panel>
            <PanelBody>
              {activeTab === 'product' && (
                <div>
                  <Text variant="heading" style={{ marginBottom: '12px' }}>Surfaces</Text>
                  <div style={{ borderRadius: '4px', border: '1px solid #24282c', overflow: 'hidden' }}>
                    {mapData.surfaces.map((surface, index) => (
                      <div
                        key={surface.id}
                        onClick={() => handleSurfaceClick(surface)}
                        style={{
                          padding: '12px',
                          borderBottom: index < mapData.surfaces.length - 1 ? '1px solid #24282c' : 'none',
                          cursor: 'pointer',
                          backgroundColor: 'transparent',
                          transition: 'background-color 120ms',
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1d20'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <Text variant="body" as="strong">{surface.title}</Text>
                        <Text variant="data" tone="muted" style={{ display: 'block', marginTop: '4px' }}>
                          {surface.id}
                        </Text>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'implementation' && (
                <div>
                  <Text variant="heading" style={{ marginBottom: '12px' }}>Zones</Text>
                  <div style={{ borderRadius: '4px', border: '1px solid #24282c', overflow: 'hidden' }}>
                    {mapData.zones.map((zone, index) => (
                      <div
                        key={zone.id}
                        onClick={() => handleZoneClick(zone)}
                        style={{
                          padding: '12px',
                          borderBottom: index < mapData.zones.length - 1 ? '1px solid #24282c' : 'none',
                          cursor: 'pointer',
                          backgroundColor: 'transparent',
                          transition: 'background-color 120ms',
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1d20'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <Text variant="body" as="strong">{zone.title}</Text>
                          <Tag tone="neutral">{zone.kind}</Tag>
                        </div>
                        <Text variant="data" tone="muted" style={{ display: 'block' }}>
                          {zone.id}
                        </Text>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'control' && (
                <div>
                  <Text variant="heading" style={{ marginBottom: '12px' }}>Critical Items</Text>
                  <div style={{ borderRadius: '4px', border: '1px solid #24282c', overflow: 'hidden', marginBottom: '24px' }}>
                    {criticals.map((crit, index) => {
                      const [type, id] = crit.subject.split(':');
                      let title = id;
                      
                      if (type === 'feature') {
                        const feature = mapData.features.find(f => f.id === id);
                        title = feature?.title || id;
                      } else if (type === 'surface') {
                        const surface = mapData.surfaces.find(s => s.id === id);
                        title = surface?.title || id;
                      } else if (type === 'zone') {
                        const zone = mapData.zones.find(z => z.id === id);
                        title = zone?.title || id;
                      }

                      return (
                        <div
                          key={crit.subject}
                          onClick={() => handleSubjectClick(crit.subject)}
                          style={{
                            padding: '12px',
                            borderBottom: index < criticals.length - 1 ? '1px solid #24282c' : 'none',
                            cursor: 'pointer',
                            backgroundColor: 'transparent',
                            transition: 'background-color 120ms',
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1d20'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                            <Text variant="body" as="strong">{title}</Text>
                            <Tag tone="crit">critical</Tag>
                          </div>
                          <Text variant="data" tone="muted" style={{ display: 'block' }}>
                            {crit.subject}
                          </Text>
                        </div>
                      );
                    })}
                  </div>

                  <Text variant="heading" style={{ marginBottom: '12px' }}>All Ownership</Text>
                  <div style={{ borderRadius: '4px', border: '1px solid #24282c', overflow: 'hidden' }}>
                    {mapData.ownership.map((own, index) => {
                      const [type, id] = own.subject.split(':');
                      let title = id;
                      
                      if (type === 'feature') {
                        const feature = mapData.features.find(f => f.id === id);
                        title = feature?.title || id;
                      } else if (type === 'surface') {
                        const surface = mapData.surfaces.find(s => s.id === id);
                        title = surface?.title || id;
                      } else if (type === 'zone') {
                        const zone = mapData.zones.find(z => z.id === id);
                        title = zone?.title || id;
                      }

                      const crit = getCriticality(own.subject);

                      return (
                        <div
                          key={own.subject}
                          onClick={() => handleSubjectClick(own.subject)}
                          style={{
                            padding: '12px',
                            borderBottom: index < mapData.ownership.length - 1 ? '1px solid #24282c' : 'none',
                            cursor: 'pointer',
                            backgroundColor: 'transparent',
                            transition: 'background-color 120ms',
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1d20'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                            <Text variant="body" as="strong">{title}</Text>
                            {crit?.level === 'critical' && <Tag tone="crit">critical</Tag>}
                          </div>
                          <Text variant="small" tone="muted" style={{ display: 'block' }}>
                            {own.owners.join(', ')}
                          </Text>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </PanelBody>
          </Panel>
        </div>

        <div>
          <Panel>
            <PanelBody>
              {!selectedItem && activeTab === 'product' && (
                <div>
                  <Text variant="title" style={{ marginBottom: '4px', display: 'block' }}>Surfaces & Features</Text>
                  <Text variant="body" tone="muted" style={{ marginBottom: '24px', display: 'block' }}>
                    Select a surface to view its features.
                  </Text>
                  
                  {mapData.surfaces.map(surface => {
                    const surfaceFeatures = mapData.features.filter(f => f.surface === surface.id);
                    return (
                      <div key={surface.id} style={{ marginBottom: '32px' }}>
                        <Text variant="heading" style={{ marginBottom: '4px', display: 'block' }}>{surface.title}</Text>
                        <Text variant="body" tone="muted" style={{ marginBottom: '16px', display: 'block' }}>{surface.what}</Text>
                        
                        {surfaceFeatures.length > 0 && (
                          <div style={{ borderRadius: '4px', border: '1px solid #24282c', overflow: 'hidden' }}>
                            {surfaceFeatures.map((feature, index) => {
                              const crit = getCriticality(`feature:${feature.id}`);
                              return (
                                <div
                                  key={feature.id}
                                  onClick={() => handleFeatureClick(feature)}
                                  style={{
                                    padding: '12px',
                                    borderBottom: index < surfaceFeatures.length - 1 ? '1px solid #24282c' : 'none',
                                    cursor: 'pointer',
                                    backgroundColor: 'transparent',
                                    transition: 'background-color 120ms',
                                  }}
                                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1d20'}
                                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                                    <Text variant="body" as="strong">{feature.title}</Text>
                                    {crit?.level === 'critical' && <Tag tone="crit">critical</Tag>}
                                    <Tag tone={feature.status === 'shipped' ? 'confirmed' : feature.status === 'building' ? 'pending' : 'neutral'}>
                                      {feature.status}
                                    </Tag>
                                  </div>
                                  <Text variant="body" tone="muted" style={{ display: 'block' }}>
                                    {feature.what}
                                  </Text>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {!selectedItem && activeTab === 'implementation' && (
                <div>
                  <Text variant="title" style={{ marginBottom: '4px', display: 'block' }}>Implementation Zones</Text>
                  <Text variant="body" tone="muted" style={{ marginBottom: '24px', display: 'block' }}>
                    Select a zone to view its details.
                  </Text>
                  
                  {mapData.zones.map(zone => (
                    <div key={zone.id} style={{ 
                      padding: '16px',
                      borderRadius: '6px',
                      border: '1px solid #24282c',
                      backgroundColor: '#121416',
                      marginBottom: '16px'
                    }}>
                      <Text variant="heading" style={{ marginBottom: '8px' }}>{zone.title}</Text>
                      <div style={{ marginBottom: '8px' }}>
                        <Text variant="body"><Text as="strong">Kind:</Text>{' '}{zone.kind}</Text>
                      </div>
                      <div style={{ marginBottom: '8px' }}>
                        <Text variant="body"><Text as="strong">ID:</Text>{' '}</Text>
                        <code style={{ 
                          fontFamily: '"Geist Mono", ui-monospace, monospace',
                          fontSize: '13px',
                          padding: '2px 4px',
                          borderRadius: '2px',
                          backgroundColor: '#1a1d20'
                        }}>{zone.id}</code>
                      </div>
                      {zone.paths && zone.paths.length > 0 && (
                        <div>
                          <Text variant="body" as="strong" style={{ marginBottom: '4px' }}>Paths:</Text>
                          <ul style={{ marginTop: '4px', paddingLeft: '20px' }}>
                            {zone.paths.map((path, i) => (
                              <li key={i}>
                                <code style={{ 
                                  fontFamily: '"Geist Mono", ui-monospace, monospace',
                                  fontSize: '13px'
                                }}>{path}</code>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!selectedItem && activeTab === 'control' && (
                <div>
                  <Text variant="title" style={{ marginBottom: '4px', display: 'block' }}>Ownership & Criticality</Text>
                  <Text variant="body" tone="muted" style={{ display: 'block' }}>Select an item to view ownership details.</Text>
                </div>
              )}

              {selectedItem && selectedItem.type === 'feature' && (
                <div>
                  <Text variant="title" style={{ marginBottom: '8px' }}>{selectedItem.data.title}</Text>
                  <code style={{ 
                    fontFamily: '"Geist Mono", ui-monospace, monospace',
                    fontSize: '13px',
                    display: 'block',
                    marginBottom: '16px'
                  }}>feature:{selectedItem.data.id}</code>
                  
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ marginBottom: '8px' }}>
                      <Text variant="body"><Text as="strong">Status:</Text>{' '}</Text>
                      <Tag tone={selectedItem.data.status === 'shipped' ? 'confirmed' : selectedItem.data.status === 'building' ? 'pending' : 'neutral'}>
                        {selectedItem.data.status}
                      </Tag>
                    </div>
                    <Text variant="body" style={{ marginBottom: '8px', display: 'block' }}>
                      <Text as="strong">What:</Text>{' '}{selectedItem.data.what}
                    </Text>
                    {selectedItem.data.why && (
                      <Text variant="body" style={{ marginBottom: '8px', display: 'block' }}>
                        <Text as="strong">Why:</Text>{' '}{selectedItem.data.why}
                      </Text>
                    )}
                    <Text variant="body" style={{ display: 'block' }}>
                      <Text as="strong">Owners:</Text>{' '}{selectedItem.data.owners.join(', ')}
                    </Text>
                  </div>

                  {loading && <Text variant="body" tone="muted">Loading pack data...</Text>}

                  {packResult && (
                    <div style={{ marginTop: '24px', paddingTop: '24px', borderTop: '1px solid #24282c' }}>
                      <Text variant="heading" style={{ marginBottom: '12px' }}>Copy Pack</Text>
                      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                        <Button size="sm" onClick={() => copyToClipboard(packResult.markdown)}>
                          Copy Markdown
                        </Button>
                        <Button size="sm" onClick={() => copyToClipboard(JSON.stringify(packResult.json, null, 2))}>
                          Copy JSON
                        </Button>
                      </div>
                      <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                        <CodeBlock prompt={null}>{packResult.markdown}</CodeBlock>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {selectedItem && selectedItem.type === 'surface' && (
                <div>
                  <Text variant="title" style={{ marginBottom: '8px' }}>{selectedItem.data.title}</Text>
                  <code style={{ 
                    fontFamily: '"Geist Mono", ui-monospace, monospace',
                    fontSize: '13px',
                    display: 'block',
                    marginBottom: '16px'
                  }}>surface:{selectedItem.data.id}</code>
                  
                  <div style={{ marginBottom: '24px' }}>
                    <Text variant="body" style={{ marginBottom: '8px', display: 'block' }}>
                      <Text as="strong">What:</Text>{' '}{selectedItem.data.what}
                    </Text>
                    <Text variant="body" style={{ display: 'block' }}>
                      <Text as="strong">Owners:</Text>{' '}{selectedItem.data.owners.join(', ')}
                    </Text>
                  </div>

                  <Text variant="heading" style={{ marginBottom: '12px' }}>Features</Text>
                  <div style={{ borderRadius: '4px', border: '1px solid #24282c', overflow: 'hidden' }}>
                    {mapData.features
                      .filter(f => f.surface === selectedItem.data.id)
                      .map((feature, index, filtered) => {
                        const crit = getCriticality(`feature:${feature.id}`);
                        return (
                          <div
                            key={feature.id}
                            onClick={() => handleFeatureClick(feature)}
                            style={{
                              padding: '12px',
                              borderBottom: index < filtered.length - 1 ? '1px solid #24282c' : 'none',
                              cursor: 'pointer',
                              backgroundColor: 'transparent',
                              transition: 'background-color 120ms',
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1d20'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <Text variant="body" as="strong">{feature.title}</Text>
                              {crit?.level === 'critical' && <Tag tone="crit">critical</Tag>}
                              <Tag tone={feature.status === 'shipped' ? 'confirmed' : feature.status === 'building' ? 'pending' : 'neutral'}>
                                {feature.status}
                              </Tag>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {selectedItem && selectedItem.type === 'zone' && (
                <div>
                  <Text variant="title" style={{ marginBottom: '8px' }}>{selectedItem.data.title}</Text>
                  <code style={{ 
                    fontFamily: '"Geist Mono", ui-monospace, monospace',
                    fontSize: '13px',
                    display: 'block',
                    marginBottom: '16px'
                  }}>zone:{selectedItem.data.id}</code>
                  
                  <div style={{ marginBottom: '24px' }}>
                    <Text variant="body" style={{ marginBottom: '8px' }}>
                      <Text as="strong">Kind:</Text> {selectedItem.data.kind}
                    </Text>
                    {selectedItem.data.paths && selectedItem.data.paths.length > 0 && (
                      <div>
                        <Text variant="body" as="strong" style={{ marginBottom: '4px' }}>Paths:</Text>
                        <ul style={{ marginTop: '4px', paddingLeft: '20px' }}>
                          {selectedItem.data.paths.map((path: string, i: number) => (
                            <li key={i}>
                              <code style={{ 
                                fontFamily: '"Geist Mono", ui-monospace, monospace',
                                fontSize: '13px'
                              }}>{path}</code>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <Text variant="heading" style={{ marginBottom: '12px' }}>Used by Features</Text>
                  <div style={{ borderRadius: '4px', border: '1px solid #24282c', overflow: 'hidden' }}>
                    {mapData.features
                      .filter(f => f.zones?.includes(selectedItem.data.id))
                      .map((feature, index, filtered) => (
                        <div
                          key={feature.id}
                          onClick={() => handleFeatureClick(feature)}
                          style={{
                            padding: '12px',
                            borderBottom: index < filtered.length - 1 ? '1px solid #24282c' : 'none',
                            cursor: 'pointer',
                            backgroundColor: 'transparent',
                            transition: 'background-color 120ms',
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1d20'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                        >
                          <Text variant="body" as="strong">{feature.title}</Text>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {selectedItem && selectedItem.type === 'subject' && (
                <div>
                  <Text variant="title" style={{ marginBottom: '8px' }}>Ownership</Text>
                  <code style={{ 
                    fontFamily: '"Geist Mono", ui-monospace, monospace',
                    fontSize: '13px',
                    display: 'block',
                    marginBottom: '16px'
                  }}>{selectedItem.subject}</code>

                  {loading && <Text variant="body" tone="muted">Loading ownership data...</Text>}

                  {whoOwnsResult && (
                    <div style={{ marginTop: '24px' }}>
                      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                        <Button size="sm" onClick={() => copyToClipboard(whoOwnsResult.markdown)}>
                          Copy Markdown
                        </Button>
                        <Button size="sm" onClick={() => copyToClipboard(JSON.stringify(whoOwnsResult.json, null, 2))}>
                          Copy JSON
                        </Button>
                      </div>
                      <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                        <CodeBlock prompt={null}>{whoOwnsResult.markdown}</CodeBlock>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  );
}
