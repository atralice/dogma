import type { AppMap } from '@appmap/core';
import { buildGraph, controlFor, controlLine, flowLine, flowNodes, flowsOf } from '@appmap/core';
// The app-map entry of the design system: pure functions with no 'use client', so this server code can call them.
import { layoutAppMap, type AppMapView, type NodeDetails } from '@appmap/ui/app-map';

// The view model of the Map page (docs/design/APP_MAP.md, section 6). Core makes the graph of the map, this file adds
// what only a repo's map has (the control line of each feature), and the design system lays it out. The local preview
// builds the example maps under web/examples/app-map with this same function. The view has no file paths and no
// modules, so the same map goes to every person, also to an invited one (D-177-1, D-172-1).

export function buildAppMapView(map: AppMap): AppMapView {
  const graph = buildGraph(map);
  const features = new Map(map.features.map(f => [f.data.id, f.data]));
  // The details of each place: its feature with the control line.
  const details: Record<string, NodeDetails> = {};
  for (const n of graph.nodes) {
    const f = n.feature ? features.get(n.feature) : undefined;
    const control = f ? controlFor(map, `feature:${f.id}`) : undefined;
    details[n.id] = { feature: f && control ? { id: f.id, title: f.title, critical: control.critical, control: controlLine(map, control) } : undefined };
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
    details,
  });
}
