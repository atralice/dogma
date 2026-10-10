import type { AppMap } from '@appmap/core';
import { buildGraph, controlFor, controlLine, flowLine, flowNodes, flowsOf, technicalSide } from '@appmap/core';
import { layoutAppMap, type AppMapView, type NodeDetails } from '@appmap/ui';

// The view model of the Map page (docs/design/APP_MAP.md, section 6). Core makes the graph of the map, this file adds
// what only a repo's map has (the control line of each feature), and the design system lays it out. The gallery lays
// out its small example maps with the same layoutAppMap, so a part of the map looks the same in both.

export function buildAppMapView(map: AppMap): AppMapView {
  const graph = buildGraph(map);
  const features = new Map(map.features.map(f => [f.data.id, f.data]));
  const modules = new Map(graph.modules.map(m => [m.id, m]));
  // The details of each place, and its technical side: what the details icon and the technical layer show.
  const details: Record<string, NodeDetails> = {};
  for (const n of graph.nodes) {
    const f = n.feature ? features.get(n.feature) : undefined;
    const control = f ? controlFor(map, `feature:${f.id}`) : undefined;
    details[n.id] = {
      entry: n.entry,
      modules: n.modules.map(id => ({ id, title: modules.get(id)?.title ?? id })),
      feature: f && control ? { id: f.id, title: f.title, critical: control.critical, control: controlLine(map, control) } : undefined,
    };
  }
  return layoutAppMap({
    ...graph,
    surfaces: map.surfaces.filter(s => !s.data.deprecated).map(s => ({ id: s.data.id, title: s.data.title })),
    zones: (map.zones ?? []).map(z => ({ id: z.data.id, title: z.data.title, surface: z.data.surface })),
    flows: flowsOf(map).map(f => {
      const steps = flowNodes(map, f).map(s => s.node);
      return { id: f.id, title: f.title, steps, segments: flowLine(graph, steps) };
    }),
    roles: (map.config.audiences ?? []).map(a => ({ id: a.id, title: a.title })),
    modules: graph.modules.map(m => ({ id: m.id, title: m.title })),
    sources: graph.sources.map(x => ({ id: x.id, kind: x.kind, title: x.title, what: x.what, owner: x.owner ?? (x.kind === 'data' ? 'ours' : 'third-party') })),
    details,
    tech: Object.fromEntries(graph.nodes.map(n => [n.id, technicalSide(graph, [n.id])])),
  });
}
