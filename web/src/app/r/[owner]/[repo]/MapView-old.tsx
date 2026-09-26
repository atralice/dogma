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

export default function MapView({ owner, repo, mapData }: { owner: string; repo: string; mapData: MapData }) {
  const [activeTab, setActiveTab] = useState<'product' | 'implementation' | 'control'>('product');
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

  return (
    <div className="container">
      {mapData.errors && mapData.errors.length > 0 && (
        <div style={{
          background: '#fff3cd',
          border: '1px solid #ffecb5',
          borderRadius: '4px',
          padding: '1rem',
          marginBottom: '1rem',
        }}>
          <h4 style={{ margin: '0 0 0.5rem 0', color: '#856404' }}>⚠️ Validation Warnings</h4>
          <ul style={{ margin: 0, paddingLeft: '1.5rem', color: '#856404' }}>
            {mapData.errors.map((err, i) => (
              <li key={i}>
                <strong>{err.file}</strong>: {err.error}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="tabs">
        <button
          className={`tab ${activeTab === 'product' ? 'active' : ''}`}
          onClick={() => setActiveTab('product')}
        >
          Product
        </button>
        <button
          className={`tab ${activeTab === 'implementation' ? 'active' : ''}`}
          onClick={() => setActiveTab('implementation')}
        >
          Implementation
        </button>
        <button
          className={`tab ${activeTab === 'control' ? 'active' : ''}`}
          onClick={() => setActiveTab('control')}
        >
          Control
        </button>
      </div>

      <div className="split-view">
        <div className="sidebar">
          {activeTab === 'product' && (
            <div>
              <h3>Surfaces</h3>
              <ul className="list">
                {mapData.surfaces.map(surface => (
                  <li key={surface.id} className="list-item" onClick={() => handleSurfaceClick(surface)}>
                    <strong>{surface.title}</strong>
                    <div style={{ fontSize: '0.9rem', color: '#666', marginTop: '0.25rem' }}>
                      {surface.id}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {activeTab === 'implementation' && (
            <div>
              <h3>Zones</h3>
              <ul className="list">
                {mapData.zones.map(zone => (
                  <li key={zone.id} className="list-item" onClick={() => handleZoneClick(zone)}>
                    <strong>{zone.title}</strong>
                    <span className="badge">{zone.kind}</span>
                    <div style={{ fontSize: '0.9rem', color: '#666', marginTop: '0.25rem' }}>
                      {zone.id}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {activeTab === 'control' && (
            <div>
              <h3>Critical Items</h3>
              <ul className="list">
                {criticals.map(crit => {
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
                    <li key={crit.subject} className="list-item" onClick={() => handleSubjectClick(crit.subject)}>
                      <strong>{title}</strong>
                      <span className="badge critical">critical</span>
                      <div style={{ fontSize: '0.9rem', color: '#666', marginTop: '0.25rem' }}>
                        {crit.subject}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <h3 style={{ marginTop: '2rem' }}>All Ownership</h3>
              <ul className="list">
                {mapData.ownership.map(own => {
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
                    <li key={own.subject} className="list-item" onClick={() => handleSubjectClick(own.subject)}>
                      <strong>{title}</strong>
                      {crit?.level === 'critical' && <span className="badge critical">critical</span>}
                      <div style={{ fontSize: '0.9rem', color: '#666', marginTop: '0.25rem' }}>
                        {own.owners.join(', ')}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="detail">
          {!selectedItem && activeTab === 'product' && (
            <div>
              <h2>Surfaces & Features</h2>
              <p>Select a surface to view its features.</p>
              
              <div style={{ marginTop: '2rem' }}>
                {mapData.surfaces.map(surface => {
                  const surfaceFeatures = mapData.features.filter(f => f.surface === surface.id);
                  return (
                    <div key={surface.id} style={{ marginBottom: '2rem' }}>
                      <h3>{surface.title}</h3>
                      <p style={{ color: '#666', marginBottom: '1rem' }}>{surface.what}</p>
                      
                      {surfaceFeatures.length > 0 && (
                        <ul className="list">
                          {surfaceFeatures.map(feature => {
                            const crit = getCriticality(`feature:${feature.id}`);
                            return (
                              <li
                                key={feature.id}
                                className="list-item"
                                onClick={() => handleFeatureClick(feature)}
                                style={{ cursor: 'pointer' }}
                              >
                                <strong>{feature.title}</strong>
                                {crit?.level === 'critical' && <span className="badge critical">critical</span>}
                                <span className={`badge ${feature.status}`}>{feature.status}</span>
                                <div style={{ fontSize: '0.9rem', color: '#666', marginTop: '0.25rem' }}>
                                  {feature.what}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!selectedItem && activeTab === 'implementation' && (
            <div>
              <h2>Implementation Zones</h2>
              <p>Select a zone to view its details.</p>
              
              <div style={{ marginTop: '2rem' }}>
                {mapData.zones.map(zone => (
                  <div key={zone.id} className="card" style={{ marginBottom: '1rem' }}>
                    <h3>{zone.title}</h3>
                    <p><strong>Kind:</strong> {zone.kind}</p>
                    <p><strong>ID:</strong> <code>{zone.id}</code></p>
                    {zone.paths && zone.paths.length > 0 && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <strong>Paths:</strong>
                        <ul style={{ marginTop: '0.25rem', paddingLeft: '1.5rem' }}>
                          {zone.paths.map((path, i) => (
                            <li key={i}><code>{path}</code></li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!selectedItem && activeTab === 'control' && (
            <div>
              <h2>Ownership & Criticality</h2>
              <p>Select an item to view ownership details.</p>
            </div>
          )}

          {selectedItem && selectedItem.type === 'feature' && (
            <div>
              <h2>{selectedItem.data.title}</h2>
              <p><code>feature:{selectedItem.data.id}</code></p>
              
              <div style={{ marginTop: '1rem' }}>
                <p><strong>Status:</strong> <span className={`badge ${selectedItem.data.status}`}>{selectedItem.data.status}</span></p>
                <p style={{ marginTop: '0.5rem' }}><strong>What:</strong> {selectedItem.data.what}</p>
                {selectedItem.data.why && (
                  <p style={{ marginTop: '0.5rem' }}><strong>Why:</strong> {selectedItem.data.why}</p>
                )}
                <p style={{ marginTop: '0.5rem' }}><strong>Owners:</strong> {selectedItem.data.owners.join(', ')}</p>
              </div>

              {loading && <p style={{ marginTop: '1rem' }}>Loading pack data...</p>}

              {packResult && (
                <div className="copy-section">
                  <h3>Copy Pack</h3>
                  <div className="copy-btns">
                    <button className="copy-btn" onClick={() => copyToClipboard(packResult.markdown)}>
                      Copy Markdown
                    </button>
                    <button className="copy-btn" onClick={() => copyToClipboard(JSON.stringify(packResult.json, null, 2))}>
                      Copy JSON
                    </button>
                  </div>
                  <div className="markdown-output">
                    <pre><code>{packResult.markdown}</code></pre>
                  </div>
                </div>
              )}
            </div>
          )}

          {selectedItem && selectedItem.type === 'surface' && (
            <div>
              <h2>{selectedItem.data.title}</h2>
              <p><code>surface:{selectedItem.data.id}</code></p>
              
              <div style={{ marginTop: '1rem' }}>
                <p><strong>What:</strong> {selectedItem.data.what}</p>
                <p style={{ marginTop: '0.5rem' }}><strong>Owners:</strong> {selectedItem.data.owners.join(', ')}</p>
              </div>

              <div style={{ marginTop: '2rem' }}>
                <h3>Features</h3>
                <ul className="list">
                  {mapData.features
                    .filter(f => f.surface === selectedItem.data.id)
                    .map(feature => {
                      const crit = getCriticality(`feature:${feature.id}`);
                      return (
                        <li
                          key={feature.id}
                          className="list-item"
                          onClick={() => handleFeatureClick(feature)}
                          style={{ cursor: 'pointer' }}
                        >
                          <strong>{feature.title}</strong>
                          {crit?.level === 'critical' && <span className="badge critical">critical</span>}
                          <span className={`badge ${feature.status}`}>{feature.status}</span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            </div>
          )}

          {selectedItem && selectedItem.type === 'zone' && (
            <div>
              <h2>{selectedItem.data.title}</h2>
              <p><code>zone:{selectedItem.data.id}</code></p>
              
              <div style={{ marginTop: '1rem' }}>
                <p><strong>Kind:</strong> {selectedItem.data.kind}</p>
                {selectedItem.data.paths && selectedItem.data.paths.length > 0 && (
                  <div style={{ marginTop: '0.5rem' }}>
                    <strong>Paths:</strong>
                    <ul style={{ marginTop: '0.25rem', paddingLeft: '1.5rem' }}>
                      {selectedItem.data.paths.map((path: string, i: number) => (
                        <li key={i}><code>{path}</code></li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div style={{ marginTop: '2rem' }}>
                <h3>Used by Features</h3>
                <ul className="list">
                  {mapData.features
                    .filter(f => f.zones?.includes(selectedItem.data.id))
                    .map(feature => (
                      <li
                        key={feature.id}
                        className="list-item"
                        onClick={() => handleFeatureClick(feature)}
                        style={{ cursor: 'pointer' }}
                      >
                        <strong>{feature.title}</strong>
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          )}

          {selectedItem && selectedItem.type === 'subject' && (
            <div>
              <h2>Ownership</h2>
              <p><code>{selectedItem.subject}</code></p>

              {loading && <p style={{ marginTop: '1rem' }}>Loading ownership data...</p>}

              {whoOwnsResult && (
                <div className="copy-section">
                  <div className="copy-btns">
                    <button className="copy-btn" onClick={() => copyToClipboard(whoOwnsResult.markdown)}>
                      Copy Markdown
                    </button>
                    <button className="copy-btn" onClick={() => copyToClipboard(JSON.stringify(whoOwnsResult.json, null, 2))}>
                      Copy JSON
                    </button>
                  </div>
                  <div className="markdown-output">
                    <pre><code>{whoOwnsResult.markdown}</code></pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
