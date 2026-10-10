import type { AppMap, AppGraph, GraphArc, GraphNode } from '@appmap/core';
import { buildGraph, controlFor, controlLine, flowLine, flowNodes, flowsOf, technicalSide } from '@appmap/core';
import { BAND_GAP, CARD_H, CARD_W, COL, DOT_GAP, LABEL_H, PAD, ROW, type AppMapView, type Band, type Box, type NodeDetails, type PlacedNode, type ZoneFrame } from './app-map-view';

export * from './app-map-view';

// View model of the app map page (docs/design/APP_MAP.md, section 6): the graph from core, a position for each node,
// and the flows as lines. Pure and plain JSON, so the web app, the local preview, the screenshots and the e2e tests
// read the same data. The layout is computed once from the main doors and never changes with the selection: the map
// has one shape (brief, "Decided against").

const NO_ZONE = '';
/** Room above the places of a zone for its name, and around them for its frame. */
const ZONE_HEAD = 40;
const ZONE_PAD = 20;

const byTitle = (a: { title: string; id: string }, b: { title: string; id: string }) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

/** The node that stands for `id` on the map: a state is drawn in the stack of its screen. */
const holder = (nodes: Map<string, GraphNode>, id: string) => nodes.get(id)?.screen ?? id;

/** The wireframe a card suggests, from what the code says about the place. A hint only: the map holds no values. */
function wireframeOf(n: GraphNode, arcs: GraphArc[]): PlacedNode['wireframe'] {
  if (n.kind !== 'screen') return undefined;
  const out = arcs.filter(a => a.from === n.id);
  if (out.some(a => a.inputs.length > 0) || n.title.toLowerCase().startsWith('sign')) return 'form';
  if (out.filter(a => a.control === 'row').length >= 1) return 'list';
  if (n.roles.length > 0 || out.some(a => a.menu)) return 'app';
  return 'page';
}

/**
 * The column of each place: how far it is from a main door. The ranking walks the arcs that are not menu arcs:
 * a menu joins every screen to every other, so it would put all of them one step from the door. A step into or
 * out of an action counts half, so an action sits between the columns of the places it joins. Menu arcs place
 * only what nothing else reaches; a node with a door of its own starts its own walk.
 */
function ranks(placed: Set<string>, nodes: Map<string, GraphNode>, arcs: GraphArc[], mains: string[]): Map<string, number> {
  const rank = new Map<string, number>();
  const edges = (menu: boolean) =>
    arcs
      .filter(a => a.from && a.kind !== 'door' && (menu || !a.menu))
      .map(a => ({ from: holder(nodes, a.from!), to: holder(nodes, a.to) }))
      .filter(e => e.from !== e.to && placed.has(e.from) && placed.has(e.to));
  const step = (a: string, b: string) => (nodes.get(a)?.kind === 'action' || nodes.get(b)?.kind === 'action' ? 0.5 : 1);
  const walk = (starts: string[], useMenu: boolean) => {
    const list = edges(useMenu);
    const queue = [...starts];
    while (queue.length) {
      queue.sort((a, b) => rank.get(a)! - rank.get(b)!);
      const at = queue.shift()!;
      for (const e of list.filter(x => x.from === at)) {
        const r = rank.get(at)! + step(e.from, e.to);
        if (!rank.has(e.to) || r < rank.get(e.to)!) {
          rank.set(e.to, r);
          queue.push(e.to);
        }
      }
    }
  };
  for (const m of mains) if (placed.has(m)) rank.set(m, 0);
  walk(mains.filter(m => placed.has(m)), false);
  walk([...rank.keys()], true);
  // What no walk reaches but has a door of its own (a webhook, a job) starts at the door column.
  const doors = new Set(arcs.filter(a => a.kind === 'door').map(a => a.to));
  const unreached = () => [...placed].filter(id => !rank.has(id));
  const own = unreached().filter(id => doors.has(id));
  for (const id of own) rank.set(id, 0);
  walk(own, false);
  const last = Math.max(0, ...rank.values());
  for (const id of unreached()) rank.set(id, Math.floor(last) + 1);
  // A card sits on a whole column, and an action dot between two columns.
  for (const [id, r] of rank) rank.set(id, nodes.get(id)?.kind === 'action' ? (Number.isInteger(r) ? r + 0.5 : r) : Math.ceil(r));
  return rank;
}

/**
 * The surface band of each place. A node with no surface (a third-party page, a message, an action) joins the band
 * of the surface that most of its arcs lead to or come from, in or out; ties go to the band of the start. A node
 * that no arc ties to a surface goes in `other`.
 */
function bandsOf(placed: string[], nodes: Map<string, GraphNode>, arcs: GraphArc[], first: string | undefined): Map<string, string> {
  const band = new Map<string, string>();
  for (const id of placed) {
    const s = nodes.get(id)!.surface;
    if (s) band.set(id, s);
  }
  for (let pass = 0; pass < 4; pass++) {
    for (const id of placed) {
      if (band.has(id)) continue;
      const votes = new Map<string, number>();
      for (const a of arcs) {
        if (!a.from || a.menu) continue;
        const [x, y] = [holder(nodes, a.from), holder(nodes, a.to)];
        const other = x === id ? y : y === id ? x : null;
        const s = other ? band.get(other) : undefined;
        if (s) votes.set(s, (votes.get(s) ?? 0) + 1);
      }
      const best = [...votes].sort((a, b) => b[1] - a[1] || Number(b[0] === first) - Number(a[0] === first) || a[0].localeCompare(b[0]))[0];
      if (best) band.set(id, best[0]);
    }
  }
  for (const id of placed) if (!band.has(id)) band.set(id, 'other');
  return band;
}

export function buildAppMapView(map: AppMap): AppMapView {
  const graph: AppGraph = buildGraph(map);
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const into = new Set(graph.arcs.map(a => a.to));
  // A state is in its closed stack. An action that only a door goes through is the dot of that door, not a place.
  const placedIds = graph.nodes.filter(n => n.kind !== 'state' && !(n.kind === 'action' && !into.has(n.id))).map(n => n.id);
  const placed = new Set(placedIds);
  const rank = ranks(placed, nodes, graph.arcs, graph.mainDoors);
  const surfaceTitles = new Map(map.surfaces.map(s => [s.data.id, s.data.title]));
  const startSurface = graph.start ? nodes.get(graph.start)?.surface : undefined;
  const band = bandsOf(placedIds, nodes, graph.arcs, startSurface);
  // Bands: the surface of the start first, then the surfaces with a main door, by title, then the rest.
  const bandIds = [...new Set(band.values())].sort((a, b) => {
    const key = (s: string) => (s === startSurface ? 0 : s === 'other' ? 3 : graph.surfaceDoors[s] ? 1 : 2);
    return key(a) - key(b) || (surfaceTitles.get(a) ?? a).localeCompare(surfaceTitles.get(b) ?? b);
  });

  const boxes = new Map<string, Box>();
  const bands: Band[] = [];
  const zones: ZoneFrame[] = [];
  const zoneSurface = new Map((map.zones ?? []).map(z => [z.data.id, z.data.surface]));
  const zoneTitles = new Map((map.zones ?? []).map(z => [z.data.id, z.data.title]));
  let top = PAD;
  const preds = (id: string) => graph.arcs.filter(a => a.from && !a.menu && holder(nodes, a.to) === id).map(a => holder(nodes, a.from!));
  const succs = (id: string) => graph.arcs.filter(a => a.from && !a.menu && holder(nodes, a.from) === id).map(a => holder(nodes, a.to));
  for (const b of bandIds) {
    const members = placedIds.filter(id => band.get(id) === b);
    const cols = [...new Set(members.map(id => rank.get(id)!))].sort((x, y) => x - y);
    // Order: by title first, then by the mean row of the places before and after it, a few sweeps each way.
    const order = new Map<number, string[]>(cols.map(c => [c, members.filter(id => rank.get(id) === c).sort((x, y) => byTitle(nodes.get(x)!, nodes.get(y)!))]));
    const row = new Map<string, number>();
    const assign = () => order.forEach(list => list.forEach((id, i) => row.set(id, i)));
    assign();
    const mean = (ids: string[]) => {
      const rows = ids.filter(i => row.has(i) && band.get(i) === b).map(i => row.get(i)!);
      return rows.length ? rows.reduce((s, r) => s + r, 0) / rows.length : undefined;
    };
    for (let sweep = 0; sweep < 4; sweep++) {
      const seq = sweep % 2 === 0 ? cols : [...cols].reverse();
      for (const c of seq) {
        const list = order.get(c)!;
        const key = new Map(list.map((id, i) => [id, mean(sweep % 2 === 0 ? preds(id) : succs(id)) ?? i]));
        list.sort((x, y) => key.get(x)! - key.get(y)! || byTitle(nodes.get(x)!, nodes.get(y)!));
        assign();
      }
    }
    // Zones: each zone of the band is a stripe of rows, so its places sit together and its frame holds only them.
    // Places in no zone take a stripe between the zones: they are the ways into them (brief, Surfaces and zones).
    const zoneOf = (id: string) => {
      const z = nodes.get(id)!.zone;
      return z && zoneSurface.get(z) === b ? z : NO_ZONE;
    };
    const cards = members.filter(id => nodes.get(id)!.kind !== 'action');
    const meanCol = (z: string) => {
      const cs = cards.filter(id => zoneOf(id) === z).map(id => rank.get(id)!);
      return cs.reduce((s, c) => s + c, 0) / Math.max(1, cs.length);
    };
    const named = [...new Set(cards.map(zoneOf))].filter(z => z !== NO_ZONE).sort((x, y) => meanCol(x) - meanCol(y) || x.localeCompare(y));
    const stripes = cards.some(id => zoneOf(id) === NO_ZONE) ? [...named.slice(0, Math.ceil(named.length / 2)), NO_ZONE, ...named.slice(Math.ceil(named.length / 2))] : named;
    let bottom = top;
    let y0 = top;
    for (const z of stripes) {
      if (z !== NO_ZONE) y0 += ZONE_HEAD;
      let rows = 0;
      for (const c of cols) {
        const list = order.get(c)!.filter(id => nodes.get(id)!.kind !== 'action' && zoneOf(id) === z);
        const cx = PAD + c * COL + CARD_W / 2;
        list.forEach((id, i) => boxes.set(id, { x: cx - CARD_W / 2, y: y0 + i * ROW, w: CARD_W, h: CARD_H, shape: 'card' }));
        rows = Math.max(rows, list.length);
      }
      bottom = Math.max(bottom, y0 + (rows - 1) * ROW + CARD_H + LABEL_H);
      if (z !== NO_ZONE) {
        const own = cards.filter(id => zoneOf(id) === z).map(id => boxes.get(id)!);
        const x = Math.min(...own.map(o => o.x)) - ZONE_PAD, right = Math.max(...own.map(o => o.x + o.w)) + ZONE_PAD;
        zones.push({ id: z, title: zoneTitles.get(z) ?? z, surface: b, x, y: y0 - ZONE_HEAD + 8, w: right - x, h: rows * ROW - ROW + CARD_H + LABEL_H + ZONE_HEAD + ZONE_PAD - 8 });
      }
      y0 += rows * ROW + (z !== NO_ZONE ? ZONE_PAD + 16 : 0);
    }
    // Action dots: at the mean height of the places they join, then pushed apart in their column.
    for (const c of cols) {
      const dots = order.get(c)!.filter(id => nodes.get(id)!.kind === 'action');
      const cx = PAD + c * COL + CARD_W / 2;
      const centre = (id: string) => {
        const ys = [...preds(id), ...succs(id)].map(n => boxes.get(n)).filter((x): x is Box => !!x && x.shape === 'card').map(x => x.y + x.h / 2);
        return ys.length ? ys.reduce((s, y) => s + y, 0) / ys.length : top + CARD_H / 2;
      };
      const wanted = dots.map(id => ({ id, y: centre(id) })).sort((x, y) => x.y - y.y || x.id.localeCompare(y.id));
      // A dot in a column of cards keeps to the gaps between them.
      const spans = order.get(c)!.map(id => boxes.get(id)).filter((x): x is Box => !!x && x.shape === 'card').map(x => [x.y - 12, x.y + x.h + LABEL_H + 12]);
      const free = (y: number) => {
        for (const [a, z] of spans) if (y > a && y < z) return z + (ROW - CARD_H - LABEL_H - 24) / 2;
        return y;
      };
      let floor = -Infinity;
      for (const d of wanted) {
        const y = free(Math.max(d.y, floor + DOT_GAP));
        boxes.set(d.id, { x: cx, y, w: 0, h: 0, shape: 'dot' });
        floor = y;
        bottom = Math.max(bottom, y + DOT_GAP);
      }
    }
    bands.push({ surface: b, title: b === 'other' ? 'Other' : (surfaceTitles.get(b) ?? b), y: top, height: bottom - top });
    top = bottom + BAND_GAP;
  }

  const placedNodes: PlacedNode[] = graph.nodes.map(n => ({ ...n, box: boxes.get(n.id), wireframe: wireframeOf(n, graph.arcs) }));
  const right = Math.max(PAD, ...[...boxes.values()].map(b => b.x + b.w));
  // The details of each place, and its technical side: what the details icon and the technical layer show.
  const features = new Map(map.features.map(f => [f.data.id, f.data]));
  const modules = new Map(graph.modules.map(m => [m.id, m]));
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
  const tech = Object.fromEntries(graph.nodes.map(n => [n.id, technicalSide(graph, [n.id])]));
  return {
    details,
    tech,
    modules: graph.modules.map(m => ({ id: m.id, title: m.title })),
    sources: graph.sources.map(x => ({ id: x.id, kind: x.kind, title: x.title, what: x.what, owner: x.owner ?? (x.kind === 'data' ? 'ours' : 'third-party') })),
    nodes: placedNodes,
    arcs: graph.arcs,
    start: graph.start,
    mainDoors: graph.mainDoors,
    surfaceDoors: graph.surfaceDoors,
    bands,
    zones,
    width: right + PAD,
    height: top - BAND_GAP + PAD,
    flows: flowsOf(map).map(f => {
      const steps = flowNodes(map, f).map(s => s.node);
      return { id: f.id, title: f.title, steps, segments: flowLine(graph, steps) };
    }),
    roles: (map.config.audiences ?? []).map(a => ({ id: a.id, title: a.title })),
    surfaces: map.surfaces.filter(s => !s.data.deprecated).map(s => ({ id: s.data.id, title: s.data.title })),
  };
}

