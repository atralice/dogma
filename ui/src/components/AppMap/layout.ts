import { BAND_GAP, CARD_H, CARD_W, COL, DOT_AT, DOT_GAP, LABEL_H, PAD, ROW, nameWidth, type AppMapGraphArc, type AppMapGraphNode, type AppMapTechSide, type AppMapView, type FlowLineView, type NodeDetails, type PlacedNode, type SurfaceBand, type ViewSource, type ZoneFrame } from './model.js';
import type { Box } from './geometry.js';

// The layout of the app map (docs/design/APP_MAP.md, section 6): a position for each place of a graph. It is computed
// once from the main doors and never changes with the selection: the map has one shape (brief, "Decided against").
// It reads only the graph and a few lists, so the web app and the gallery lay out a map the same way.

/** What the layout needs: core's graph of the map, and the lists that name its parts. */
export interface AppMapInput {
  nodes: AppMapGraphNode[];
  arcs: AppMapGraphArc[];
  mainDoors: string[];
  surfaceDoors: Record<string, string>;
  start: string | null;
  surfaces: Array<{ id: string; title: string }>;
  zones: Array<{ id: string; title: string; surface: string }>;
  flows: FlowLineView[];
  roles: Array<{ id: string; title: string }>;
  modules: Array<{ id: string; title: string }>;
  sources: ViewSource[];
  details: Record<string, NodeDetails>;
  tech: Record<string, AppMapTechSide>;
}

const NO_ZONE = '';
/** Room above the places of a zone for its name (clear of the door icons on the cards), and around them for its frame. */
const ZONE_HEAD = 50;
const ZONE_PAD = 20;

const byTitle = (a: { title: string; id: string }, b: { title: string; id: string }) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

/** The node that stands for `id` on the map: a state is drawn in the stack of its screen. */
const holder = (nodes: Map<string, AppMapGraphNode>, id: string) => nodes.get(id)?.screen ?? id;

/** The wireframe a card suggests, from what the code says about the place. A hint only: the map holds no values. */
function wireframeOf(n: AppMapGraphNode, arcs: AppMapGraphArc[]): PlacedNode['wireframe'] {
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
function ranks(placed: Set<string>, nodes: Map<string, AppMapGraphNode>, arcs: AppMapGraphArc[], mains: string[]): Map<string, number> {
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
function bandsOf(placed: string[], nodes: Map<string, AppMapGraphNode>, arcs: AppMapGraphArc[], first: string | undefined): Map<string, string> {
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

export function layoutAppMap(input: AppMapInput): AppMapView {
  const graph = input;
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const into = new Set(graph.arcs.map(a => a.to));
  // A state is in its closed stack. An action that only a door goes through is the dot of that door, not a place.
  const placedIds = graph.nodes.filter(n => n.kind !== 'state' && !(n.kind === 'action' && !into.has(n.id))).map(n => n.id);
  const placed = new Set(placedIds);
  const rank = ranks(placed, nodes, graph.arcs, graph.mainDoors);
  // Columns: a gap holds the action dots between two columns, past the names of the arcs into them. A gap whose
  // names are long is wider, so a name covers neither the card it leaves nor the dot it reaches.
  const dotRoom = (g: number) => {
    const into = graph.arcs.filter(a => a.from && rank.get(a.to) === g + 0.5 && nodes.get(a.to)?.kind === 'action' && nodes.get(holder(nodes, a.from))?.kind !== 'action');
    return Math.max(DOT_AT * (COL - CARD_W), ...into.map(a => nameWidth(a) + 36));
  };
  const lastCol = Math.ceil(Math.max(0, ...rank.values()));
  const colStart = [PAD];
  for (let g = 0; g < lastCol; g++) colStart.push(colStart[g] + CARD_W + Math.max(COL - CARD_W, dotRoom(g) + (1 - DOT_AT) * (COL - CARD_W)));
  const colX = (c: number) => colStart[c] ?? PAD + c * COL;
  const surfaceTitles = new Map(input.surfaces.map(s => [s.id, s.title]));
  const startSurface = graph.start ? nodes.get(graph.start)?.surface : undefined;
  const band = bandsOf(placedIds, nodes, graph.arcs, startSurface);
  // Bands: the surface of the start first, then the surfaces with a main door, by title, then the rest. Then each
  // next band is the one with the most arcs to the bands above it, so the arcs between surfaces stay short.
  const byKey = [...new Set(band.values())].sort((a, b) => {
    const key = (s: string) => (s === startSurface ? 0 : s === 'other' ? 3 : graph.surfaceDoors[s] ? 1 : 2);
    return key(a) - key(b) || (surfaceTitles.get(a) ?? a).localeCompare(surfaceTitles.get(b) ?? b);
  });
  const links = (x: string, above: string[]) =>
    graph.arcs.filter(a => {
      if (!a.from || a.menu) return false;
      const [p, q] = [band.get(holder(nodes, a.from)), band.get(holder(nodes, a.to))];
      return (p === x && q !== undefined && above.includes(q)) || (q === x && p !== undefined && above.includes(p));
    }).length;
  const bandIds: string[] = [];
  for (const rest = [...byKey]; rest.length; ) {
    const best = rest.reduce((m, x) => (links(x, bandIds) > links(m, bandIds) ? x : m), rest[0]);
    bandIds.push(best);
    rest.splice(rest.indexOf(best), 1);
  }

  const boxes = new Map<string, Box>();
  const bands: SurfaceBand[] = [];
  const zones: ZoneFrame[] = [];
  const zoneSurface = new Map(input.zones.map(z => [z.id, z.surface]));
  const zoneTitles = new Map(input.zones.map(z => [z.id, z.title]));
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
        const cx = colX(c) + CARD_W / 2;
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
      const cx = colX(Math.floor(c)) + CARD_W + dotRoom(Math.floor(c));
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
  return {
    details: input.details,
    tech: input.tech,
    modules: input.modules,
    sources: input.sources,
    nodes: placedNodes,
    arcs: graph.arcs,
    start: graph.start,
    mainDoors: graph.mainDoors,
    surfaceDoors: graph.surfaceDoors,
    bands,
    zones,
    width: right + PAD,
    height: top - BAND_GAP + PAD,
    flows: input.flows,
    roles: input.roles,
    surfaces: input.surfaces,
  };
}

