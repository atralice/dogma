'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ActionDot, AppMapNode, ArcLabel, LayersControl, MapArcs, MapCanvas, MapControlBar, MapMenu, Text, ViewSelector, arcWidth, pointAlong, type MapArc } from '@appmap/ui';
import type { GraphArc } from '@appmap/core';
import {
  CARD_W,
  DEFAULT_LAYERS,
  PAD,
  arcLanes,
  arcPoints,
  drawnArcs,
  drawnBy,
  flowLayout,
  hiddenNodes,
  lanternLight,
  spreadLabels,
  type AppMapView as View,
  type Box,
  type Layers,
  type PlacedNode,
  type Selection,
} from '@/lib/app-map-view';

// The app map (docs/design/APP_MAP.md): the places of the app and the ways between them. It opens at a main door,
// in the lantern: the selected place, its arcs and the places they reach are lit; the rest keeps its place, dark.
// The controls float on the map and stay small. Drag or scroll to move; Ctrl or ⌘ and scroll to scale.

interface Props {
  owner: string;
  repo: string;
  view: View;
  /** `?node=<id>`: the place to open at. Default: the start of the map. */
  initialSelected?: string;
  /** `?view=whole` or `?view=flow:<id>`. Default: the lantern. */
  initialView?: string;
}

const KIND_WORD = { screen: 'Screen', state: 'State', message: 'Message', 'third-party': 'Third-party page', cli: 'CLI', action: 'Action' } as const;
const MIN_SCALE = 0.25;
const MAX_SCALE = 1.6;

/** The second line under a card: the address, or what the place is when it has none. */
function metaOf(n: PlacedNode): string | undefined {
  if (n.address) return n.address;
  if (n.kind === 'third-party') return n.owner ? `third party · ${n.owner}` : 'third party';
  if (n.kind === 'message') return 'outside the app';
  if (n.kind === 'screen' && !n.error) return 'no address';
  return undefined;
}

const sample = (style: CSSProperties) => <span style={{ display: 'block', width: 40, height: 0, borderTopWidth: 2, borderTopStyle: 'solid', borderTopColor: 'currentColor', ...style }} />;

export default function AppMapView({ owner, repo, view, initialSelected, initialView }: Props) {
  const byId = useMemo(() => new Map(view.nodes.map((n) => [n.id, n])), [view]);
  const known = (id: string | undefined) => (id && byId.has(id) ? id : undefined);
  const first = known(initialSelected) ?? view.start ?? view.nodes.find((n) => n.box)?.id ?? '';
  const flowIds = new Set(view.flows.map((f) => `flow:${f.id}`));
  const [mode, setMode] = useState<string>(initialView === 'whole' || (initialView && flowIds.has(initialView)) ? initialView : 'lantern');
  const [selection, setSelection] = useState<Selection>({ kind: 'node', id: drawnBy(view, first) });
  const [layers, setLayers] = useState<Layers>(DEFAULT_LAYERS);
  const [role, setRole] = useState(view.roles[0]?.id ?? '');
  const flowId = mode.startsWith('flow:') ? mode.slice(5) : null;

  // Positions: the map's own, or a flow drawn as a line.
  const line = useMemo(() => (flowId ? flowLayout(view, flowId) : null), [view, flowId]);
  const boxOf = useCallback((id: string): Box | undefined => (line ? line.boxes[id] : byId.get(id)?.box), [line, byId]);
  const width = line ? line.width : view.width;
  const height = line ? line.height : view.height;

  const arcs = useMemo<GraphArc[]>(() => {
    if (!flowId) return drawnArcs(view, layers);
    const flow = view.flows.find((f) => f.id === flowId)!;
    const ids = new Set(flow.segments.flatMap((s) => s.arcs ?? []));
    return view.arcs.filter((a) => ids.has(a.id));
  }, [view, layers, flowId]);
  const hidden = useMemo(() => hiddenNodes(view, layers), [view, layers]);
  const shown = useMemo(
    () => view.nodes.filter((n) => (line ? n.id in line.boxes : n.box && !hidden.has(n.id))),
    [view, line, hidden],
  );
  const light = useMemo(() => (mode === 'lantern' ? lanternLight(view, arcs, selection) : null), [mode, view, arcs, selection]);
  const lanes = useMemo(() => arcLanes(view, arcs), [view, arcs]);

  // The canvas: a viewport that moves over the map.
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1200, h: 720 });
  const [t, setT] = useState({ x: 0, y: 0, scale: 0.9 });
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  /** The centre of a selection on the map. */
  const centreOf = useCallback(
    (s: Selection) => {
      if (s.kind === 'arc') {
        const a = view.arcs.find((x) => x.id === s.id);
        const [p, q] = [a?.from && boxOf(drawnBy(view, a.from)), a && boxOf(drawnBy(view, a.to))];
        if (p && q) return { x: (p.x + p.w / 2 + q.x + q.w / 2) / 2, y: (p.y + p.h / 2 + q.y + q.h / 2) / 2 };
        return null;
      }
      const b = boxOf(drawnBy(view, s.id));
      return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null;
    },
    [view, boxOf],
  );
  // A click selects, and the map centres on the selection. A flow starts at its first step.
  useEffect(() => {
    if (line) {
      // A flow fits the width of the screen, so the whole line shows.
      const scale = Math.min(1, Math.max(MIN_SCALE, (size.w - 64) / width));
      setT({ scale, x: (size.w - width * scale) / 2, y: size.h / 2 - (height / 2) * scale });
      return;
    }
    const c = centreOf(selection);
    if (c) setT((old) => ({ ...old, x: size.w / 2 - c.x * old.scale, y: size.h / 2 - c.y * old.scale }));
  }, [selection, line, size.w, size.h, centreOf, width, height]);
  // The address keeps the place and the view, so a link opens the same map.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set(selection.kind, selection.id);
    url.searchParams.delete(selection.kind === 'node' ? 'arc' : 'node');
    if (mode === 'lantern') url.searchParams.delete('view');
    else url.searchParams.set('view', mode);
    window.history.replaceState(null, '', url);
  }, [selection, mode]);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        const [cx, cy] = [e.clientX - r.left, e.clientY - r.top];
        setT((o) => {
          const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, o.scale * Math.exp(-e.deltaY * 0.0025)));
          return { scale, x: cx - ((cx - o.x) / o.scale) * scale, y: cy - ((cy - o.y) / o.scale) * scale };
        });
      } else setT((o) => ({ ...o, x: o.x - e.deltaX, y: o.y - e.deltaY }));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  const onPointerDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { x: e.clientX, y: e.clientY, ox: t.x, oy: t.y, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    setDragging(true);
    setT((o) => ({ ...o, x: d.ox + dx, y: d.oy + dy }));
  };
  const onPointerUp = () => {
    drag.current = null;
    setDragging(false);
  };

  const select = (s: Selection) => setSelection(s);
  const locked = (a: GraphArc) => a.lock.length > 0 && !a.lock.includes(role);
  const selectedNode = selection.kind === 'node' ? drawnBy(view, selection.id) : null;

  const lines: MapArc[] = [];
  const named: Array<{ arc: GraphArc; at: { x: number; y: number }; lit: boolean; text: string }> = [];
  for (const a of arcs) {
    const [from, to] = [boxOf(drawnBy(view, a.from!)), boxOf(drawnBy(view, a.to))];
    if (!from || !to) continue;
    const points = arcPoints(from, to, lanes.get(a.id) ?? 0);
    const lit = !light || light.arcs.has(a.id);
    const own = (selectedNode !== null && drawnBy(view, a.from!) === selectedNode) || (selection.kind === 'arc' && selection.id === a.id);
    const target = byId.get(drawnBy(view, a.to));
    lines.push({
      id: a.id,
      points,
      width: a.menu ? 1.2 : arcWidth(a.weight),
      tone: locked(a) || a.menu ? 'faint' : a.error ? 'crit' : own && mode === 'lantern' ? 'accent' : 'ink',
      dash: locked(a) || a.error ? 'dashed' : a.kind === 'side-effect' ? 'dotted' : 'solid',
      lit,
      arrow: target?.kind !== 'action',
      label: a.name ? `${a.name}: to ${target?.title ?? a.to}` : `to ${target?.title ?? a.to}`,
    });
    const showName = a.name && (flowId || (mode === 'lantern' && lit) || (selection.kind === 'arc' && selection.id === a.id));
    if (showName) named.push({ arc: a, at: pointAlong(points, 0.5), lit, text: a.name! });
  }
  // A step with no way to the next in the map: the flow shows the gap.
  if (flowId) {
    for (const [i, s] of view.flows.find((f) => f.id === flowId)!.segments.entries()) {
      if (s.arcs) continue;
      const [p, q] = [boxOf(s.from), boxOf(s.to)];
      if (p && q) lines.push({ id: `gap:${i}`, points: arcPoints(p, q), width: 1.2, tone: 'faint', dash: 'dashed', arrow: false, label: 'No arc in the map' });
    }
  }

  const labels = spreadLabels(named);
  const doorOf = (id: string) => view.arcs.find((a) => a.kind === 'door' && a.to === id);
  const mainDoorItems = view.mainDoors.map((id) => ({ id, label: byId.get(id)?.title ?? id, meta: byId.get(id)?.address }));
  const nodeTitle = (id: string) => byId.get(id)?.title ?? id;

  return (
    <main style={{ position: 'relative', height: 'calc(100vh - 104px)', minHeight: 560 }}>
      <Text as="h1" variant="title" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        Map
      </Text>
      <div style={{ position: 'absolute', left: 16, top: 12, right: 16, zIndex: 5 }}>
        <MapControlBar>
          <ViewSelector value={mode} flows={view.flows} onChange={setMode} />
          <MapMenu
            label="Main doors"
            trigger="Doors"
            sections={[{ heading: 'Main doors', items: mainDoorItems }]}
            onChange={(id) => {
              setMode('lantern');
              select({ kind: 'node', id });
            }}
          />
          <LayersControl
            layers={[
              { id: 'errors', label: 'Errors', on: layers.errors, sample: sample({ borderTopStyle: 'dashed' }) },
              { id: 'sideEffects', label: 'Side effects', on: layers.sideEffects, sample: sample({ borderTopStyle: 'dotted' }) },
              { id: 'menu', label: 'Menu arcs', on: layers.menu, sample: sample({ borderTopWidth: 1, opacity: 0.6 }) },
            ]}
            onToggle={(id) => setLayers((l) => ({ ...l, [id]: !l[id as keyof Layers] }))}
            roles={view.roles}
            role={role}
            onRole={setRole}
          />
          <Text variant="small" tone="faint" style={{ alignSelf: 'center' }}>
            {selection.kind === 'node' ? `${KIND_WORD[byId.get(selection.id)?.kind ?? 'screen']} · ${nodeTitle(selection.id)}` : `Arc · ${view.arcs.find((a) => a.id === selection.id)?.name ?? ''}`}
          </Text>
        </MapControlBar>
      </div>
      <div
        ref={viewport}
        role="application"
        aria-label={`App map of ${owner}/${repo}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        data-view={mode}
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          cursor: dragging ? 'grabbing' : 'grab',
          touchAction: 'none',
        }}
      >
        <MapCanvas
          data-map-world
          width={width}
          height={height}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            transformOrigin: '0 0',
            transform: `translate(${t.x}px, ${t.y}px) scale(${t.scale})`,
            transition: dragging ? 'none' : 'transform 280ms ease',
          }}
        >
          {!line &&
            view.bands.map((b) => (
              <Text key={b.surface} variant="label" as="span" style={{ position: 'absolute', left: PAD, top: b.y - 40 }}>
                {b.title}
              </Text>
            ))}
          <MapArcs width={width} height={height} arcs={lines} onSelect={(id) => !id.startsWith('gap:') && select({ kind: 'arc', id })} />
          {shown.map((n) => {
            const b = boxOf(n.id)!;
            const lit = !light || light.nodes.has(n.id);
            const selected = selection.kind === 'node' && drawnBy(view, selection.id) === n.id;
            const label = `${KIND_WORD[n.kind]} ${n.title}${n.error ? ', error' : ''}${n.states.length ? `, ${n.states.length + 1} states` : ''}`;
            const door = doorOf(n.id);
            if (n.kind === 'action') {
              return <ActionDot key={n.id} x={b.x} y={b.y} lit={lit} selected={selected} clock={!!door?.schedule} label={label} onSelect={() => select({ kind: 'node', id: n.id })} />;
            }
            return (
              <AppMapNode
                key={n.id}
                kind={n.kind === 'state' ? 'state' : n.kind}
                title={n.title}
                meta={metaOf(n)}
                error={n.error}
                wireframe={n.wireframe}
                x={b.x}
                y={b.y}
                width={CARD_W}
                lit={lit}
                selected={selected}
                door={door ? { locked: door.lock.length > 0, main: door.main, singleUse: door.singleUse, clock: !!door.schedule } : null}
                stack={n.states.length ? n.states.length + 1 : undefined}
                label={label}
                data-node={n.id}
                onSelect={() => select({ kind: 'node', id: n.id })}
              />
            );
          })}
          {labels.map(({ arc, at, lit }) => (
            <ArcLabel
              key={arc.id}
              name={arc.name}
              control={arc.control}
              x={at.x}
              y={at.y}
              inputs={arc.inputs.length}
              locked={locked(arc)}
              error={arc.error}
              sideEffect={arc.kind === 'side-effect'}
              lit={lit}
              selected={selection.kind === 'arc' && selection.id === arc.id}
              label={`${arc.name}: from ${nodeTitle(drawnBy(view, arc.from!))} to ${nodeTitle(arc.to)}${locked(arc) ? ', locked' : ''}`}
              onSelect={() => select({ kind: 'arc', id: arc.id })}
            />
          ))}
        </MapCanvas>
      </div>
      {/* Plain words for screen readers: what is lit now. */}
      <p aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        {light ? `${light.nodes.size} places lit.` : mode === 'whole' ? 'The whole map is lit.' : `Flow ${flowId}.`}
      </p>
    </main>
  );
}
