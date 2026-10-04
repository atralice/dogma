'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { MapCanvas, MapEdges, MapLane, MapNode, Panel, PanelBody, PanelHeader, Text, KeyValue, type KeyValueItem, CriticalMark, InlineCode, Button, ModeSwitch, TextLink, OwnerList } from '@appmap/ui';
import { MAP_VIEWS, NOT_SET, relatedKeys, type GraphNode, type MapGraph, type MapGraphs, type MapViewKind } from '@/lib/map-graph';
import type { DecisionView } from '@/lib/glance';
import { buildEditPrompt, type EditActor, type MapEdit } from '@/lib/map-edits';
import { usePendingEdits } from '../usePendingEdits';
import { InlineText } from '../InlineText';
import { DecisionItem } from '../DecisionItem';
import { E2ETests } from '../E2ETests';
import { AddAlwaysAsk, EditForm, PendingChanges } from './MapEdits';

interface Props {
  owner: string;
  repo: string;
  /** One graph per view (the left lane changes, features and zones stay), plus node details shared by all views. */
  graphs: MapGraphs;
  initialView?: MapViewKind;
  /** Preselected node key, e.g. `feature:map-pack`. */
  initialSelected?: string;
  /** The signed-in person, recorded on control edits. */
  actor: EditActor | null;
  /** YYYY-MM-DD, for control edits. */
  today: string;
}

const KIND_LABEL = { surface: 'Surface', feature: 'Feature', zone: 'Zone' } as const;
const GROUP_LABEL = { flow: 'Flow', role: 'Role', app: 'App' } as const;
const nodeLabel = (n: GraphNode) => (n.group ? GROUP_LABEL[n.group] : KIND_LABEL[n.kind]);
const VIEW_HINT: Record<MapViewKind, string> = {
  surfaces: 'Grouped by surface: where a user meets the product.',
  flows: 'Grouped by flow: the path a user follows to a goal, in step order.',
  roles: 'Grouped by role: the kind of user who uses each feature.',
  apps: 'Grouped by the app each feature appears in.',
};
const VIEW_IDS = MAP_VIEWS.map((v) => v.id);

function Decisions({ decisions }: { decisions: DecisionView[] }) {
  if (decisions.length === 0) return <Text tone="muted">No decision recorded</Text>;
  return (
    <div>
      {decisions.map((d) => (
        <DecisionItem key={d.uid} d={d} showScope={false} />
      ))}
    </div>
  );
}

function NodePanel({ node, basePath, onClear, onEdit }: { node: GraphNode; basePath: string; onClear: () => void; onEdit: () => void }) {
  const d = node.detail;
  const items: KeyValueItem[] = [];
  if (d.what) items.push({ term: 'What', value: d.what });
  if (node.kind !== 'zone' && !node.group) items.push({ term: 'Reach', value: d.reach ? <InlineText text={d.reach} /> : <Text tone="muted">No reach recorded</Text> });
  if (d.entry.length) items.push({ term: 'Entry', value: d.entry.map((p) => <InlineCode key={p}>{p}</InlineCode>) });
  if (d.paths.length) items.push({ term: 'Paths', value: d.paths.map((p) => <InlineCode key={p}>{p}</InlineCode>) });
  items.push({
    term: 'Control',
    value: (
      <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'baseline' }}>
        {d.control.critical && <CriticalMark hideLabel />}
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
  if (d.groupings) {
    const g = d.groupings;
    const links = (route: string, list: Array<{ id: string; title: string }>, none: string) =>
      list.length ? (
        <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px' }}>
          {list.map((x) => <TextLink key={x.id} as={Link} href={`${basePath}/${route}/${x.id}`}>{x.title}</TextLink>)}
        </span>
      ) : <Text tone="muted">{none}</Text>;
    items.push({ term: 'Flows', value: g.flows.length ? (
      <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '8px' }}>
        {g.flows.map((f) => <TextLink key={f.id} as={Link} href={`${basePath}/fl/${f.id}`}>{f.title} (step {f.step} of {f.steps})</TextLink>)}
      </span>
    ) : <Text tone="muted">In no flow</Text> });
    items.push({ term: 'Roles', value: links('ro', g.roles, 'No role recorded') });
  }
  if (d.e2e) items.push({ term: 'E2E tests', value: <E2ETests e2e={d.e2e} /> });
  if (!node.group) items.push({ term: 'Owners', value: <OwnerList people={d.owners} showRoles /> });

  return (
    <Panel>
      <PanelHeader
        title={node.title}
        meta={nodeLabel(node)}
        actions={
          <span style={{ display: 'inline-flex', gap: '12px', alignItems: 'center' }}>
          {!node.group && <Button size="sm" variant="ghost" onClick={onEdit}>Edit</Button>}
          <Button size="sm" variant="ghost" onClick={onClear} aria-label="Clear selection">✕</Button>
          </span>
        }
      />
      <PanelBody>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <KeyValue items={items} />
          {node.group ? (
            <>
              <Text variant="small" tone="muted">Select a feature to see its control and decisions.</Text>
              {d.href && (
                <TextLink as={Link} href={`${basePath}${d.href}`}>
                  Open {GROUP_LABEL[node.group].toLowerCase()} page →
                </TextLink>
              )}
            </>
          ) : (
            <>
              <div>
                <Text variant="label" as="p" style={{ marginBottom: '8px' }}>Decisions</Text>
                <Decisions decisions={d.decisions} />
              </div>
              <TextLink as={Link} href={`${basePath}${d.href}`}>
                Open {KIND_LABEL[node.kind].toLowerCase()} page →
              </TextLink>
            </>
          )}
        </div>
      </PanelBody>
    </Panel>
  );
}

function SummaryPanel({ graph, basePath, onSelect, onAdd }: { graph: MapGraph; basePath: string; onSelect: (key: string) => void; onAdd: (edit: MapEdit) => void }) {
  const s = graph.summary;
  return (
    <Panel>
      <PanelHeader title="The map" meta={`${s.surfaces} surfaces · ${s.flows} flows · ${s.roles} roles · ${s.features} features · ${s.zones} zones`} />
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
                    <CriticalMark hideLabel />
                    <Text>{c.title}</Text>
                    <Text variant="small" tone="muted">{c.decides}</Text>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <Text variant="label" as="p" style={{ marginBottom: '8px' }}>E2E tests</Text>
            <Text as="p" tone="muted" style={{ marginBottom: '8px' }}>
              {s.e2e.covered} of {s.e2e.features} features list e2e tests.
            </Text>
            <TextLink as={Link} href={`${basePath}/control/e2e`}>
              {s.e2e.gaps.length ? `${s.e2e.gaps.length} critical with no e2e tests →` : 'E2E tests →'}
            </TextLink>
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

export default function MapView({ owner, repo, graphs: { views: graphs, details }, initialView = 'surfaces', initialSelected, actor, today }: Props) {
  /** A node with its details: group nodes carry their own, every other node's are shared across views. */
  const withDetail = (n: GraphNode): GraphNode => (n.detail ? n : { ...n, detail: details[n.key] });
  const basePath = `/r/${owner}/${repo}`;
  const [selected, setSelectedRaw] = useState<string | null>(initialSelected ?? null);
  const [editing, setEditing] = useState(false);
  const setSelected = (key: string | null) => {
    setSelectedRaw(key);
    setEditing(false);
  };

  const [view, setView] = useState<MapViewKind>(initialView);
  const graph = graphs[view];
  // Only the groups change between views; a selected feature or zone stays selected.
  const changeView = (next: MapViewKind) => {
    setView(next);
    if (selected && !graphs[next].nodes.some((n) => n.key === selected)) setSelected(null);
  };
  const onlyUnset = view !== 'surfaces' && graph.nodes.filter((n) => n.group).every((n) => n.id === NOT_SET);
  const { edits, add, remove, clear } = usePendingEdits(owner, repo, (e) => {
    const found = graphs.surfaces.nodes.find((x) => 'key' in e && x.key === e.key);
    const n = found && withDetail(found);
    if (!n) return false;
    if (e.type === 'mark') return n.detail.ownMark === e.decides;
    if (e.type !== 'set') return false;
    const now = { title: n.title, what: n.detail.what, reach: n.detail.reach, surface: n.detail.surfaceId, appears_in: n.detail.appearsIn?.join(', '), audiences: n.detail.audiences?.join(', ') }[e.field];
    return (now ?? '') === e.to;
  });
  const edited = new Set(edits.flatMap((e) => (e.type === 'set' || e.type === 'mark' ? [e.key] : [])));
  const prompt = buildEditPrompt(`${owner}/${repo}`, edits, actor, today);
  const related = useMemo(() => (selected ? relatedKeys(graph, selected) : null), [graph, selected]);
  const found = selected ? graph.nodes.find((n) => n.key === selected) : undefined;
  const node = found && withDetail(found);
  const toggle = (key: string) => setSelected(selected === key ? null : key);

  return (
    <main style={{ maxWidth: '1280px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>
        Map
      </Text>
      <Text tone="muted" as="p" style={{ marginBottom: '16px' }}>
        What users see, and the code behind it. ▲ marks a critical part or zone; a feature that only uses a critical zone shows it when you select it. Zones have dashed borders.
      </Text>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', marginBottom: '16px' }}>
        <ModeSwitch<MapViewKind> value={view} onChange={changeView} modes={VIEW_IDS} aria-label="Map view" />
        <Text variant="small" tone="muted">{VIEW_HINT[view]}</Text>
      </div>
      {onlyUnset && (
        <Text variant="small" tone="muted" as="p" style={{ marginBottom: '16px' }}>
          {view === 'flows'
            ? 'No flows are recorded yet. Add a file in .map/flows/ with the features of the flow, in order.'
            : `No ${view} are recorded yet. Declare them in appmap.yaml (roles are its audiences), or select a surface and use Edit to set them.`}
        </Text>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', alignItems: 'flex-start' }}>
        <Panel
          style={{ flex: '1 1 640px', minWidth: 0, overflowX: 'auto' }}
          onKeyDown={(e) => e.key === 'Escape' && setSelected(null)}
        >
          <MapCanvas
            width={graph.width}
            height={graph.height}
            // The ground fills the panel when the graph is narrower than it; wider graphs scroll.
            style={{ minWidth: '100%' }}
            onClick={(e) => e.target === e.currentTarget && setSelected(null)}
            aria-label="Map of groups, features and zones"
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
                subject={n.subject}
                meta={n.meta}
                critical={n.critical && !n.viaZones}
                selected={selected === n.key}
                dimmed={related ? !related.has(n.key) : false}
                x={n.x}
                y={n.y}
                width={n.width}
                onSelect={() => toggle(n.key)}
                aria-label={`${nodeLabel(n)} ${n.title}${n.critical ? ', critical' : ''}${edited.has(n.key) ? ', edited' : ''}`}
              />
            ))}
          </MapCanvas>
        </Panel>

        <aside style={{ flex: '0 1 360px', minWidth: '280px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {node && editing ? (
            <Panel>
              <PanelHeader title={`Edit ${node.title}`} meta={nodeLabel(node)} />
              <PanelBody>
                <EditForm
                  node={node}
                  graph={graph}
                  onSave={(next) => {
                    add(...next);
                    setEditing(false);
                  }}
                  onCancel={() => setEditing(false)}
                />
              </PanelBody>
            </Panel>
          ) : node ? (
            <NodePanel node={node} basePath={basePath} onClear={() => setSelected(null)} onEdit={() => setEditing(true)} />
          ) : (
            <SummaryPanel graph={graph} basePath={basePath} onSelect={setSelected} onAdd={(e) => add(e)} />
          )}
          {edits.length > 0 && (
            <PendingChanges
              repo={`${owner}/${repo}`}
              edits={edits}
              prompt={prompt}
              onRemove={remove}
              onClear={clear}
            />
          )}
        </aside>
      </div>
    </main>
  );
}
