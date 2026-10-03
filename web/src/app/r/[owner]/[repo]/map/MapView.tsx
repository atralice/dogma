'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  MapCanvas,
  MapEdges,
  MapLane,
  MapNode,
  Panel,
  PanelBody,
  PanelHeader,
  Text,
  KeyValue,
  type KeyValueItem,
  Criticality,
  InlineCode,
  Button,
} from '@appmap/ui';
import { relatedKeys, type GraphNode, type MapGraph } from '@/lib/map-graph';
import type { DecisionView } from '@/lib/glance';
import { addEdit, buildEditPrompt, type EditActor, type MapEdit } from '@/lib/map-edits';
import { Owners } from '../Owners';
import { AddAlwaysAsk, EditForm, PendingChanges } from './MapEdits';

interface Props {
  owner: string;
  repo: string;
  graph: MapGraph;
  /** Preselected node key, e.g. `feature:map-pack`. */
  initialSelected?: string;
  /** The signed-in person, recorded on control edits. */
  actor: EditActor | null;
  /** YYYY-MM-DD, for control edits. */
  today: string;
}

const KIND_LABEL = { surface: 'Surface', feature: 'Feature', zone: 'Zone' } as const;

function Decisions({ decisions }: { decisions: DecisionView[] }) {
  if (decisions.length === 0) return <Text tone="muted">No decision recorded</Text>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {decisions.map((d) => (
        <div key={d.id}>
          <Text>{d.what}</Text>
          {d.why && <Text variant="small" tone="muted" as="p">Why: {d.why}</Text>}
          <Text variant="small" tone="faint" as="p">{d.byline}</Text>
        </div>
      ))}
    </div>
  );
}

function NodePanel({ node, basePath, onClear, onEdit }: { node: GraphNode; basePath: string; onClear: () => void; onEdit: () => void }) {
  const d = node.detail;
  const items: KeyValueItem[] = [];
  if (d.what) items.push({ term: 'What', value: d.what });
  if (node.kind !== 'zone') items.push({ term: 'Reach', value: d.reach || <Text tone="muted">No reach recorded</Text> });
  if (d.entry.length) items.push({ term: 'Entry', value: d.entry.map((p) => <InlineCode key={p}>{p}</InlineCode>) });
  if (d.paths.length) items.push({ term: 'Paths', value: d.paths.map((p) => <InlineCode key={p}>{p}</InlineCode>) });
  items.push({
    term: 'Control',
    value: (
      <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'baseline' }}>
        {d.control.critical && <Criticality level="critical" hideLabel />}
        <Text>{d.control.line}</Text>
      </span>
    ),
  });
  if (d.control.marks.length) {
    items.push({
      term: 'Marked',
      value: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {d.control.marks.map((m) => (
            <Text key={m.subject} variant="small" tone="muted">
              {m.title}: {m.decides}, {m.attribution}
            </Text>
          ))}
        </div>
      ),
    });
  }
  items.push({ term: 'Owners', value: <Owners names={d.owners} /> });

  return (
    <Panel>
      <PanelHeader
        title={node.title}
        meta={KIND_LABEL[node.kind]}
        actions={
          <span style={{ display: 'inline-flex', gap: '12px', alignItems: 'center' }}>
          <Button size="sm" variant="ghost" onClick={onEdit}>Edit</Button>
          <button type="button" onClick={onClear} aria-label="Clear selection" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--text-muted)' }}>
            ✕
          </button>
          </span>
        }
      />
      <PanelBody>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <KeyValue items={items} />
          <div>
            <Text variant="label" as="p" style={{ marginBottom: '8px' }}>Decisions</Text>
            <Decisions decisions={d.decisions} />
          </div>
          <Link href={`${basePath}${d.href}`} style={{ color: 'var(--text-link)', textDecoration: 'none' }}>
            Open {KIND_LABEL[node.kind].toLowerCase()} page →
          </Link>
        </div>
      </PanelBody>
    </Panel>
  );
}

function SummaryPanel({ graph, onSelect, onAdd }: { graph: MapGraph; onSelect: (key: string) => void; onAdd: (edit: MapEdit) => void }) {
  const s = graph.summary;
  return (
    <Panel>
      <PanelHeader title="The map" meta={`${s.surfaces} surfaces · ${s.features} features · ${s.zones} zones`} />
      <PanelBody>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Text tone="muted">Select a part or a zone to see its path, who decides it, and its decisions.</Text>
          <div>
            <Text variant="label" as="p" style={{ marginBottom: '8px' }}>Critical</Text>
            {s.critical.length === 0 ? (
              <Text tone="muted">Nothing is marked critical yet.</Text>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {s.critical.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => onSelect(c.key)}
                    style={{ display: 'flex', gap: '8px', alignItems: 'center', background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }}
                  >
                    <Criticality level="critical" hideLabel />
                    <Text>{c.title}</Text>
                    <Text variant="small" tone="muted">{c.decides}</Text>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <Text variant="label" as="p" style={{ marginBottom: '8px' }}>App-wide decisions</Text>
            <Decisions decisions={s.globalDecisions} />
          </div>
          <AddAlwaysAsk onAdd={onAdd} />
        </div>
      </PanelBody>
    </Panel>
  );
}

const storageKey = (owner: string, repo: string) => `appmap:map-edits:${owner}/${repo}`;

export default function MapView({ owner, repo, graph, initialSelected, actor, today }: Props) {
  const basePath = `/r/${owner}/${repo}`;
  const [selected, setSelectedRaw] = useState<string | null>(initialSelected ?? null);
  const [editing, setEditing] = useState(false);
  const setSelected = (key: string | null) => {
    setSelectedRaw(key);
    setEditing(false);
  };

  // Pending edits survive a reload in this browser only. They are a draft, not shared state.
  const [edits, setEdits] = useState<MapEdit[]>([]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey(owner, repo));
      if (saved) setEdits(JSON.parse(saved));
    } catch {}
  }, [owner, repo]);
  const updateEdits = (next: MapEdit[]) => {
    setEdits(next);
    try {
      if (next.length) localStorage.setItem(storageKey(owner, repo), JSON.stringify(next));
      else localStorage.removeItem(storageKey(owner, repo));
    } catch {}
  };
  const edited = new Set(edits.flatMap((e) => (e.type === 'always-ask' ? [] : [e.key])));
  const prompt = buildEditPrompt(`${owner}/${repo}`, edits, actor, today);
  const related = useMemo(() => (selected ? relatedKeys(graph, selected) : null), [graph, selected]);
  const node = selected ? graph.nodes.find((n) => n.key === selected) : undefined;
  const toggle = (key: string) => setSelected(selected === key ? null : key);

  return (
    <main style={{ maxWidth: '1280px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
        Map
      </Text>
      <Text tone="muted" as="p" style={{ marginBottom: '24px' }}>
        What users see, and the code behind it. ▲ marks a critical area. Zones have dashed borders.
      </Text>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', alignItems: 'flex-start' }}>
        <div
          style={{ flex: '1 1 640px', minWidth: 0, overflowX: 'auto', border: '1px solid var(--border-default)', borderRadius: '8px' }}
          onKeyDown={(e) => e.key === 'Escape' && setSelected(null)}
        >
          <MapCanvas
            width={graph.width}
            height={graph.height}
            onClick={(e) => e.target === e.currentTarget && setSelected(null)}
            aria-label="Map of surfaces, features and zones"
          >
            {graph.lanes.map((lane) => (
              <MapLane key={lane.label} x={lane.x} y={12}>
                {lane.label}
              </MapLane>
            ))}
            <MapEdges
              width={graph.width}
              height={graph.height}
              edges={graph.edges.map((e) => ({ from: e.a, to: e.b, hot: related ? related.has(e.from) && related.has(e.to) : false }))}
            />
            {graph.nodes.map((n) => (
              <MapNode
                key={n.key}
                kind={n.kind}
                title={
                  edited.has(n.key) ? (
                    <>
                      {n.title} <Text tone="accent" aria-label="edited">•</Text>
                    </>
                  ) : (
                    n.title
                  )
                }
                subject={n.kind === 'zone' ? undefined : n.key}
                meta={n.meta}
                criticality={n.critical ? 'critical' : undefined}
                selected={selected === n.key}
                dimmed={related ? !related.has(n.key) : false}
                x={n.x}
                y={n.y}
                width={n.width}
                onSelect={() => toggle(n.key)}
                aria-label={`${KIND_LABEL[n.kind]} ${n.title}${n.critical ? ', critical' : ''}${edited.has(n.key) ? ', edited' : ''}`}
              />
            ))}
          </MapCanvas>
        </div>

        <aside style={{ flex: '0 1 360px', minWidth: '280px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {node && editing ? (
            <Panel>
              <PanelHeader title={`Edit ${node.title}`} meta={KIND_LABEL[node.kind]} />
              <PanelBody>
                <EditForm
                  node={node}
                  graph={graph}
                  onSave={(next) => {
                    updateEdits(next.reduce(addEdit, edits));
                    setEditing(false);
                  }}
                  onCancel={() => setEditing(false)}
                />
              </PanelBody>
            </Panel>
          ) : node ? (
            <NodePanel node={node} basePath={basePath} onClear={() => setSelected(null)} onEdit={() => setEditing(true)} />
          ) : (
            <SummaryPanel graph={graph} onSelect={setSelected} onAdd={(e) => updateEdits(addEdit(edits, e))} />
          )}
          {edits.length > 0 && (
            <PendingChanges
              repo={`${owner}/${repo}`}
              edits={edits}
              prompt={prompt}
              onRemove={(i) => updateEdits(edits.filter((_, j) => j !== i))}
              onClear={() => updateEdits([])}
            />
          )}
        </aside>
      </div>
    </main>
  );
}
