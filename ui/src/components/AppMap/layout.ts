import { BAND_GAP, CARD_H, CARD_W, COL, DOT_AT, DOT_GAP, LABEL_H, PAD, ROW, nameWidth, stackActions, type AppMapGraphArc, type AppMapGraphNode, type AppMapTechSide, type AppMapView, type FlowLineView, type NodeDetails, type PlacedNode, type SurfaceBand, type ViewSource, type ZoneFrame } from './model.js';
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
/** Space between two blocks in one column: two zones, or a zone and a place in no zone. */
const BLOCK_GAP = 48;

const byTitle = (a: { title: string; id: string }, b: { title: string; id: string }) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

/** The node that stands for `id` on the map: a state is drawn in the stack of its screen. */
const holder = (nodes: Map<string, AppMapGraphNode>, id: string) => nodes.get(id)?.screen ?? holderOf.get(nodes)?.get(id) ?? id;
/** The actions inside a stack, by the node map of a layout: they are drawn by their screen, as its states are. */
const holderOf = new WeakMap<Map<string, AppMapGraphNode>, Map<string, string>>();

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
 * How far each id is from the starts, walking the edges: the column of a block or of a place (APP_MAP.md, section 6:
 * layers by distance from the doors). What no walk reaches but `restart` allows starts a walk of its own at 0; the rest
 * sits one column before the first place it leads to, or after the place before it.
 */
function walkRanks(ids: readonly string[], edges: ReadonlyArray<[string, string]>, starts: readonly string[], restart: (id: string) => boolean, menuEdges: ReadonlyArray<[string, string]> = []): Map<string, number> {
  const rank = new Map<string, number>();
  const outOf = (list: ReadonlyArray<[string, string]>) => {
    const out = new Map<string, string[]>();
    for (const [a, b] of list) if (a !== b) out.set(a, [...(out.get(a) ?? []), b]);
    return out;
  };
  const plain = outOf(edges), all = outOf([...edges, ...menuEdges]);
  const known = new Set(ids);
  const walk = (from: string[], out = plain) => {
    const queue = from.filter(id => known.has(id));
    for (const id of queue) if (!rank.has(id)) rank.set(id, 0);
    while (queue.length) {
      // The nearest first, also among places a new walk finds: a walk that starts from places in different columns
      // gives each place its shortest distance, not the distance from whichever start came first.
      let k = 0;
      for (let j = 1; j < queue.length; j++) if (rank.get(queue[j])! < rank.get(queue[k])!) k = j;
      const at = queue.splice(k, 1)[0];
      for (const to of out.get(at) ?? []) {
        if (!known.has(to) || rank.has(to)) continue;
        rank.set(to, rank.get(at)! + 1);
        queue.push(to);
      }
    }
  };
  walk([...starts]);
  // Menu arcs place only what nothing else reaches: a menu joins every screen to every other.
  walk([...rank.keys()], all);
  walk(ids.filter(id => !rank.has(id) && restart(id)));
  walk([...rank.keys()], all);
  // A place that no walk reaches sits one column before the first place it leads to, else after what leads to it.
  const every = [...edges, ...menuEdges];
  for (let left = ids.filter(id => !rank.has(id)); left.length; left = left.filter(id => !rank.has(id))) {
    const id = left.find(x => every.some(([a, b]) => (a === x && rank.has(b)) || (b === x && rank.has(a)))) ?? left[0];
    const next = every.filter(([a, b]) => a === id && rank.has(b)).map(([, b]) => rank.get(b)! - 1);
    const before = every.filter(([a, b]) => b === id && rank.has(a)).map(([a]) => rank.get(a)! + 1);
    // Column 0 is for the doors the map opens at: a place nothing reaches is at least one column in.
    rank.set(id, next.length ? Math.max(1, Math.min(...next)) : Math.max(1, ...before));
    walk([id]);
  }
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
      // An action dot is on the arc of the control that starts it: it stays in the surface of the place before it.
      const before = nodes.get(id)?.kind === 'action' ? arcs.filter(a => a.from && !a.menu && holder(nodes, a.to) === id).map(a => band.get(holder(nodes, a.from!))).find(Boolean) : undefined;
      if (before) {
        band.set(id, before);
        continue;
      }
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
  // An action inside a stack is in the card, as the states are (stackActions).
  const inStack = stackActions(graph.nodes, graph.arcs);
  holderOf.set(nodes, inStack);
  const placedIds = graph.nodes.filter(n => n.kind !== 'state' && !(n.kind === 'action' && !into.has(n.id)) && !inStack.has(n.id)).map(n => n.id);
  const placed = new Set(placedIds);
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
  const isAction = (id: string) => nodes.get(id)?.kind === 'action';
  const arcsFrom = (id: string, menu = false) => graph.arcs.filter(a => a.from && a.menu === menu && a.kind !== 'door' && holder(nodes, a.from) === id && placed.has(holder(nodes, a.to)));
  /** The places an arc from `id` leads to, through action dots: the walk between two places. */
  const reach = (id: string, seen = new Set<string>(), menu = false): string[] =>
    arcsFrom(id, menu).flatMap(a => {
      const to = holder(nodes, a.to);
      if (!isAction(to)) return [to];
      if (seen.has(to)) return [];
      seen.add(to);
      return reach(to, seen);
    });
  const edgesOf = (menu: boolean): Array<[string, string]> => placedIds.filter(id => !isAction(id)).flatMap(id => [...new Set(reach(id, new Set(), menu))].filter(t => t !== id).map(t => [id, t] as [string, string]));
  const cardEdges = edgesOf(false), menuCardEdges = edgesOf(true);
  /** The places that lead to `id`, back through action dots: an action that only another action leads to has them too. */
  const from = (id: string, seen: Set<string>): string[] =>
    graph.arcs
      .filter(a => a.from && !a.menu && holder(nodes, a.to) === id)
      .flatMap(a => {
        const x = holder(nodes, a.from!);
        if (!placed.has(x)) return [];
        if (!isAction(x)) return [x];
        if (seen.has(x)) return [];
        seen.add(x);
        return from(x, seen);
      });
  /** The places before and after an action dot. */
  const dotEnds = (id: string) => ({
    before: [...new Set(from(id, new Set([id])))],
    after: [...new Set(reach(id))],
  });
  const gapWidth = (names: number[]) => {
    const room = Math.max(DOT_AT * (COL - CARD_W), ...names.map(w => w + 36));
    return { room, width: Math.max(COL - CARD_W, room + (1 - DOT_AT) * (COL - CARD_W)) };
  };
  const namesInto = (dots: string[]) => graph.arcs.filter(a => a.from && dots.includes(a.to) && !isAction(holder(nodes, a.from))).map(a => nameWidth(a));
  let top = PAD;
  // Columns: one walk over every place of the map, from its start, so the surfaces share their columns and an arc from
  // one surface to the next keeps going right (APP_MAP.md, section 6: layers by distance from the doors). An action dot
  // sits after the column of the place before it.
  const allCards = placedIds.filter(id => !isAction(id));
  const firstStart = [graph.start, ...graph.mainDoors].find(id => id && allCards.includes(id));
  const col = walkRanks(allCards, cardEdges, firstStart ? [firstStart] : [], id => graph.mainDoors.includes(id), menuCardEdges);
  const allDots = placedIds.filter(isAction);
  const dotCol = new Map(allDots.map(id => [id, Math.min(...dotEnds(id).before.map(x => col.get(x) ?? Infinity), Infinity)]));
  for (const d of allDots) {
    if (Number.isFinite(dotCol.get(d))) continue;
    // Nothing placed before it: one column before what it leads to; nothing on either side: the first column.
    const c = Math.min(...dotEnds(d).after.map(x => (col.get(x) ?? 1) - 1));
    dotCol.set(d, Number.isFinite(c) ? Math.max(0, c) : 0);
  }
  const nCols = Math.max(0, ...col.values()) + 1;
  const gaps = [...Array(nCols)].map((_, c) => gapWidth(namesInto(allDots.filter(d => dotCol.get(d) === c))));
  const colX: number[] = [PAD];
  for (let c = 1; c < nCols; c++) colX.push(colX[c - 1] + CARD_W + gaps[c - 1].width);

  for (const b of bandIds) {
    const members = placedIds.filter(id => band.get(id) === b);
    const cards = members.filter(id => !isAction(id));
    const zoneOf = (id: string) => {
      const z = nodes.get(id)!.zone;
      return z && zoneSurface.get(z) === b ? z : NO_ZONE;
    };
    const dots = members.filter(isAction);

    // Groups: a zone is one rectangle over the columns its places use; a place in no zone is a group of one. A group
    // takes the first rows that are free in all its columns, so zones sit side by side and the map does not grow tall.
    const groups = [...new Set(cards.map(id => (zoneOf(id) === NO_ZONE ? `node:${id}` : `zone:${zoneOf(id)}`)))].map(key => {
      const own = cards.filter(id => (zoneOf(id) === NO_ZONE ? `node:${id}` : `zone:${zoneOf(id)}`) === key);
      const cs = own.map(id => col.get(id)!);
      const [c0, c1] = [Math.min(...cs), Math.max(...cs)];
      const rows = Math.max(...[...Array(c1 - c0 + 1)].map((_, k) => own.filter(id => col.get(id) === c0 + k).length));
      const zone = key.startsWith('zone:');
      return { key, own, c0, c1, zone, h: (rows - 1) * ROW + CARD_H + LABEL_H + (zone ? ZONE_HEAD + ZONE_PAD : 0) };
    });
    const centre = new Map<string, number>();
    // Order: groups by their first column, then by the height of the places that lead in, as they are placed.
    const leadIn = (g: (typeof groups)[number]) => {
      const own = new Set(g.own);
      const ys = cardEdges.filter(([x, y]) => own.has(y) && !own.has(x) && centre.has(x)).map(([x]) => centre.get(x)!);
      return ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : Infinity;
    };
    const taken: Array<Array<[number, number]>> = [...Array(nCols)].map(() => []);
    const free = (g: (typeof groups)[number], y: number) => {
      for (let c = g.c0; c <= g.c1; c++) for (const [a, z] of taken[c]) if (y < z + BLOCK_GAP && a < y + g.h + BLOCK_GAP) return false;
      return true;
    };
    let bottom = top;
    const placedGroups: Array<{ g: (typeof groups)[number]; y: number }> = [];
    for (const rest = [...groups]; rest.length; ) {
      // The lead-in of each group once per pass, not in the comparator: it reads every arc.
      const lead = new Map(rest.map(g => [g.key, leadIn(g)]));
      rest.sort((p, q) => p.c0 - q.c0 || lead.get(p.key)! - lead.get(q.key)! || p.key.localeCompare(q.key));
      const g = rest.shift()!;
      // Near the places that lead in, in the first free rows from there.
      const want = Number.isFinite(lead.get(g.key)!) ? Math.max(top, lead.get(g.key)! - CARD_H / 2 - (g.zone ? ZONE_HEAD : 0)) : top;
      const candidates = [want, top, ...[...Array(g.c1 - g.c0 + 1)].flatMap((_, k) => taken[g.c0 + k].map(([, z]) => z + BLOCK_GAP))].filter(y => y >= top).sort((p, q) => Math.abs(p - want) - Math.abs(q - want) || p - q);
      const y = candidates.find(c => free(g, c)) ?? Math.max(top, ...taken.flat().map(([, z]) => z + BLOCK_GAP));
      for (let c = g.c0; c <= g.c1; c++) taken[c].push([y, y + g.h]);
      const oy = y + (g.zone ? ZONE_HEAD : 0);
      for (let c = g.c0; c <= g.c1; c++) {
        const list = g.own.filter(id => col.get(id) === c).sort((p, q) => {
          const lead = (id: string) => {
            const ys = cardEdges.filter(([x, t]) => t === id && centre.has(x)).map(([x]) => centre.get(x)!);
            return ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : Infinity;
          };
          return lead(p) - lead(q) || byTitle(nodes.get(p)!, nodes.get(q)!);
        });
        list.forEach((id, r) => {
          boxes.set(id, { x: colX[c], y: oy + r * ROW, w: CARD_W, h: CARD_H, shape: 'card' });
          centre.set(id, oy + r * ROW + CARD_H / 2);
        });
      }
      if (g.zone) {
        const z = g.key.slice(5);
        const x0 = colX[g.c0] - ZONE_PAD;
        zones.push({ id: z, title: zoneTitles.get(z) ?? z, surface: b, x: x0, y: y + 8, w: colX[g.c1] + CARD_W + ZONE_PAD - x0, h: g.h - 8 });
      }
      bottom = Math.max(bottom, y + g.h);
      placedGroups.push({ g, y });
    }
    // A place on its own sits level with the middle of the places it leads to, when that spot is free: right to left,
    // so a place with many ways out is not at the top of them.
    for (let c = nCols - 1; c >= 0; c--) {
      for (const pg of placedGroups.filter(x => x.g.c0 === c && !x.g.zone)) {
        const id = pg.g.own[0];
        const ys = cardEdges.filter(([x, y]) => x === id && y !== id && centre.has(y) && (col.get(y) ?? 0) > c).map(([, y]) => centre.get(y)!);
        if (!ys.length) continue;
        const want = Math.max(top, ys.reduce((sum, v) => sum + v, 0) / ys.length - CARD_H / 2);
        if (Math.abs(want - pg.y) < 8) continue;
        const others = taken[c].filter(([a, z]) => !(a === pg.y && z === pg.y + pg.g.h));
        if (others.some(([a, z]) => want < z + BLOCK_GAP && a < want + pg.g.h + BLOCK_GAP)) continue;
        taken[c] = [...others, [want, want + pg.g.h]];
        pg.y = want;
        boxes.set(id, { ...boxes.get(id)!, y: want });
        centre.set(id, want + CARD_H / 2);
        bottom = Math.max(bottom, want + pg.g.h);
      }
    }

    // Action dots: after the column of the place before them, past the names of the arcs into them, at the mean height
    // of the places they join, pushed apart.
    for (let c = 0; c < nCols; c++) {
      let floor = -Infinity;
      const here = dots.filter(d => dotCol.get(d) === c).map(id => {
        const ys = [...dotEnds(id).before, ...dotEnds(id).after].map(x => centre.get(x)).filter((v): v is number => v !== undefined);
        return { id, y: ys.length ? ys.reduce((s, v) => s + v, 0) / ys.length : top + CARD_H / 2 };
      });
      for (const d of here.sort((p, q) => p.y - q.y || p.id.localeCompare(q.id))) {
        const y = Math.max(d.y, floor + DOT_GAP);
        boxes.set(d.id, { x: colX[c] + CARD_W + gaps[c].room, y, w: 0, h: 0, shape: 'dot' });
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

