import { BAND_GAP, CARD_H, CARD_W, COL, COPY_W, cardSize, DOT_AT, DOT_GAP, LABEL_H, PAD, ROW, nameWidth, stackActions, stayActions, type AppMapGraphArc, type AppMapGraphNode, type AppMapView, type FlowLineView, type NodeDetails, type PlacedNode, type SurfaceBand, type ZoneFrame } from './model.js';
import type { Box } from './geometry.js';

// The layout of the app map (docs/design/APP_MAP.md, section 6): a position for each place of a input. It is computed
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
  details: Record<string, NodeDetails>;
  /** The surfaces in the order the start leads to them. The layout sets it. */
  bandOrder?: string[];
}

const NO_ZONE = '';
/** Room above the places of a zone for its name (clear of the door icons on the cards), and around them for its frame. */
const ZONE_HEAD = 50;
const ZONE_PAD = 20;
/** Space between two blocks in one column: two zones, or a zone and a place in no zone. */
const BLOCK_GAP = 48;

const byTitle = (a: { title: string; id: string }, b: { title: string; id: string }) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

/** The mean of the numbers, or `empty` when there are none. */
const mean = (xs: number[], empty: number) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : empty);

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
function bandsOf(placed: string[], nodes: Map<string, AppMapGraphNode>, arcs: AppMapGraphArc[], first: string | undefined, holder: (id: string) => string): Map<string, string> {
  const band = new Map<string, string>();
  for (const id of placed) {
    const s = nodes.get(id)!.surface;
    if (s) band.set(id, s);
  }
  for (let pass = 0; pass < 4; pass++) {
    for (const id of placed) {
      if (band.has(id)) continue;
      // An action dot is on the arc of the control that starts it: it stays in the surface of the place before it.
      const before = nodes.get(id)?.kind === 'action' ? arcs.filter(a => a.from && !a.menu && holder(a.to) === id).map(a => band.get(holder(a.from!))).find(Boolean) : undefined;
      if (before) {
        band.set(id, before);
        continue;
      }
      const votes = new Map<string, number>();
      for (const a of arcs) {
        if (!a.from || a.menu) continue;
        const [x, y] = [holder(a.from), holder(a.to)];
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

/**
 * The arcs that land on a copy of their place, and the copies (brief, Surfaces and zones: the map draws a place more
 * than one time, so that the layout does not turn around it). An arc gets a copy when it goes to another surface, or to
 * an error page that more than one screen leads to. Each screen (or action dot, through the screen before it) that leads
 * there gets one copy in its own surface; the layout places the copy as a place of that surface.
 */
/** The places of the map: not a state (it is in its stack), an action in a stack or a tray, or a door's own dot. */
function placedOf(input: AppMapInput, inStack: Map<string, string>, stays: Set<string>) {
  const into = new Set(input.arcs.map(a => a.to));
  return new Set(input.nodes.filter(n => n.kind !== 'state' && !(n.kind === 'action' && !into.has(n.id)) && !inStack.has(n.id) && !stays.has(n.id)).map(n => n.id));
}

/**
 * An action that screens of two surfaces start, as the billing of a trainer and of an admin: its dot is in one of them.
 * Each other surface gets a copy of the dot, with the outcomes of the action, so no arc goes from one surface to another.
 * The copies of the places the outcomes land on come after (cardCopies).
 */
function actionCopies(input: AppMapInput): { input: AppMapInput; copyOf: Record<string, string>; arcs: AppMapGraphArc[] } {
  const nodes = new Map(input.nodes.map(n => [n.id, n]));
  const inStack = stackActions(input.nodes, input.arcs);
  const holder = (id: string) => nodes.get(id)?.screen ?? inStack.get(id) ?? id;
  const placed = placedOf(input, inStack, stayActions(input.nodes, input.arcs));
  const startSurface = input.start ? nodes.get(input.start)?.surface : undefined;
  const band = bandsOf([...placed], nodes, input.arcs, startSurface, holder);
  const copyOf: Record<string, string> = {};
  const extraNodes: AppMapGraphNode[] = [];
  const extraArcs: AppMapGraphArc[] = [];
  for (const act of input.nodes.filter(n => n.kind === 'action' && placed.has(n.id))) {
    const home = band.get(act.id);
    const ins = input.arcs.filter(a => a.from && !a.menu && a.kind !== 'door' && a.to === act.id && placed.has(holder(a.from)));
    for (const other of new Set(ins.map(a => band.get(holder(a.from!))).filter((b): b is string => !!b && b !== home))) {
      const key = `copy:${act.id}@${other}`;
      extraNodes.push({ ...act, id: key, surface: other, zone: undefined, main: false });
      for (const a of ins.filter(x => band.get(holder(x.from!)) === other)) copyOf[a.id] = key;
      for (const a of input.arcs.filter(x => x.from === act.id)) extraArcs.push({ ...a, id: `${a.id}@${other}`, from: key });
    }
  }
  return {
    input: { ...input, nodes: [...input.nodes, ...extraNodes], arcs: [...input.arcs.map(a => (copyOf[a.id] ? { ...a, to: copyOf[a.id] } : a)), ...extraArcs] },
    copyOf,
    arcs: extraArcs,
  };
}

function withCopies(input: AppMapInput): { input: AppMapInput; copyOf: Record<string, string> } {
  const nodes = new Map(input.nodes.map(n => [n.id, n]));
  const inStack = stackActions(input.nodes, input.arcs);
  const holder = (id: string) => nodes.get(id)?.screen ?? inStack.get(id) ?? id;
  const placed = placedOf(input, inStack, stayActions(input.nodes, input.arcs));
  const startSurface = input.start ? nodes.get(input.start)?.surface : undefined;
  const band = bandsOf([...placed], nodes, input.arcs, startSurface, holder);
  /** The screen an arc starts from: an action dot stands for the place that leads to it. */
  const anchorOf = (id: string, seen = new Set<string>()): string => {
    if (nodes.get(id)?.kind !== 'action' || seen.has(id)) return id;
    seen.add(id);
    const a = input.arcs.find(x => x.from && !x.menu && x.to === id && holder(x.from) !== id);
    return a ? anchorOf(holder(a.from!), seen) : id;
  };
  const isCard = (id: string) => placed.has(id) && nodes.get(id)?.kind !== 'action';
  const candidates = input.arcs.filter(a => a.from && !a.menu && a.kind !== 'door' && placed.has(holder(a.from)) && isCard(holder(a.to)) && holder(a.from) !== holder(a.to));
  const errorLeads = new Map<string, Set<string>>();
  for (const a of candidates) {
    const t = holder(a.to);
    if (nodes.get(t)?.error) errorLeads.set(t, new Set([...(errorLeads.get(t) ?? []), anchorOf(holder(a.from!))]));
  }
  const copyOf: Record<string, string> = {};
  const extra = new Map<string, AppMapGraphNode>();
  for (const a of candidates) {
    const [f, t] = [holder(a.from!), holder(a.to)];
    const far = band.get(f) !== band.get(t);
    const shared = (errorLeads.get(t)?.size ?? 0) > 1;
    // A way back to the main door of a surface (its home) from a place that the home does not lead to: a copy of the
    // home near the place, as the long line back would cross the surface.
    const home = input.mainDoors.includes(t) && !far && !input.arcs.some(x => x.from && holder(x.from) === t && holder(x.to) === anchorOf(f));
    if (!far && !shared && !home) continue;
    // A place in another surface: one copy in each surface that leads to it. A shared error page: one copy for each
    // screen that leads to it, next to that screen.
    const key = far ? `copy:${t}@${band.get(f)}` : `copy:${t}@${anchorOf(f)}${home && !shared ? ':home' : ''}`;
    copyOf[a.id] = key;
    if (!extra.has(key)) {
      const n = nodes.get(t)!;
      extra.set(key, { ...n, id: key, screen: undefined, states: [], surface: band.get(f), zone: undefined, main: false });
    }
  }
  // The order in which the start leads to the other surfaces, by the order of its arcs: login sends an athlete to Hoy
  // first. The surfaces keep that order on the map, as the arcs between them are copies now.
  const leadsTo: string[] = [];
  for (const a of candidates) {
    const [f, t] = [band.get(holder(a.from!)), band.get(holder(a.to))];
    if (f === startSurface && t && t !== f && !leadsTo.includes(t)) leadsTo.push(t);
  }
  return {
    input: { ...input, nodes: [...input.nodes, ...extra.values()], arcs: input.arcs.map(a => (copyOf[a.id] ? { ...a, to: copyOf[a.id] } : a)), bandOrder: leadsTo },
    copyOf,
  };
}

/** Room between two surfaces side by side: the frame of each, and the name of the next one. */
const BAND_GAP_X = 200;

/**
 * Surfaces side by side, in rows, so the map is about as wide as a screen and each surface reads as one app next to
 * the others. A surface keeps its own shape; the copies keep the arcs between surfaces short, so none needs to be under
 * another. The order is the order of the bands: the start first.
 */
function packBands(packs: Array<{ ids: string[]; zones: ZoneFrame[]; band: SurfaceBand }>, boxes: Map<string, Box>) {
  if (!packs.length) return;
  const area = packs.reduce((s, p) => s + (p.band.width + BAND_GAP_X) * (p.band.height + BAND_GAP), 0);
  const target = Math.max(...packs.map(p => p.band.width), Math.sqrt(area * 1.8));
  // The first row leaves room over it for the names of its surfaces.
  let x = PAD, y = PAD + 40, shelf = 0;
  for (const p of packs) {
    if (x > PAD && x + p.band.width > PAD + target) {
      x = PAD;
      // Room for the names of the next row over it: far out they are large.
      y += shelf + BAND_GAP * 2;
      shelf = 0;
    }
    const [dx, dy] = [x - p.band.x, y - p.band.y];
    for (const id of p.ids) {
      const b = boxes.get(id);
      if (b) boxes.set(id, { ...b, x: b.x + dx, y: b.y + dy });
    }
    for (const z of p.zones) Object.assign(z, { x: z.x + dx, y: z.y + dy });
    Object.assign(p.band, { x, y });
    x += p.band.width + BAND_GAP_X;
    shelf = Math.max(shelf, p.band.height);
  }
}

export function layoutAppMap(input: AppMapInput): AppMapView {
  const acts = actionCopies(input);
  const { input: withCopy, copyOf: cards } = withCopies(acts.input);
  const copyOf = { ...acts.copyOf, ...cards };
  const view = layoutPlaces(withCopy);
  // A copy has the shape of its place, smaller: a phone screen stays tall.
  const copies = view.nodes
    .filter(n => n.id.startsWith('copy:') && n.box)
    .map(n => {
      if (n.box!.shape === 'dot') return { key: n.id, id: n.id.slice(5, n.id.lastIndexOf('@')), box: n.box! };
      const size = cardSize(n);
      const [w, h] = size.w === CARD_W ? [COPY_W, Math.round(COPY_W * 0.62)] : [Math.round(size.w * 0.75), Math.round(size.h * 0.75)];
      return { key: n.id, id: n.id.slice(5, n.id.lastIndexOf('@')), box: { ...n.box!, x: n.box!.x + (size.w - w) / 2, w, h } };
    });
  // The arcs out of a copy of an action are drawn as the arcs of the map: their ids end in `@<surface>`.
  return { ...view, nodes: view.nodes.filter(n => !n.id.startsWith('copy:')), arcs: [...input.arcs, ...acts.arcs], copies, copyOf };
}

function layoutPlaces(input: AppMapInput): AppMapView {
  const nodes = new Map(input.nodes.map(n => [n.id, n]));
  const into = new Set(input.arcs.map(a => a.to));
  // A state is in its closed stack. An action that only a door goes through is the dot of that door, not a place.
  // An action inside a stack is in the card, as the states are (stackActions).
  const inStack = stackActions(input.nodes, input.arcs);
  /** The node that stands for `id` on the map: a state, or an action inside a stack, is drawn by its screen. */
  const holder = (id: string) => nodes.get(id)?.screen ?? inStack.get(id) ?? id;
  // An action that leaves the person where they are has no dot: the tray of the place that starts it holds it.
  const stays = stayActions(input.nodes, input.arcs);
  const placedIds = input.nodes.filter(n => n.kind !== 'state' && !(n.kind === 'action' && !into.has(n.id)) && !inStack.has(n.id) && !stays.has(n.id)).map(n => n.id);
  const placed = new Set(placedIds);
  const surfaceTitles = new Map(input.surfaces.map(s => [s.id, s.title]));
  const startSurface = input.start ? nodes.get(input.start)?.surface : undefined;
  const band = bandsOf(placedIds, nodes, input.arcs, startSurface, holder);
  // Bands: the surface of the start first, then the surfaces with a main door, by title, then the rest. Then each
  // next band is the one with the most arcs to the bands above it, so the arcs between surfaces stay short.
  const byKey = [...new Set(band.values())].sort((a, b) => {
    const key = (s: string) => (s === startSurface ? 0 : s === 'other' ? 3 : input.surfaceDoors[s] ? 1 : 2);
    const led = (s: string) => (input.bandOrder?.includes(s) ? input.bandOrder.indexOf(s) : Infinity);
    return key(a) - key(b) || led(a) - led(b) || (surfaceTitles.get(a) ?? a).localeCompare(surfaceTitles.get(b) ?? b);
  });
  const links = (x: string, above: string[]) =>
    input.arcs.filter(a => {
      if (!a.from || a.menu) return false;
      const [p, q] = [band.get(holder(a.from)), band.get(holder(a.to))];
      return (p === x && q !== undefined && above.includes(q)) || (q === x && p !== undefined && above.includes(p));
    }).length;
  const bandIds: string[] = [];
  // With the order from the start, the bands keep it; else each next band is the one with the most arcs to those above.
  if (input.bandOrder?.length) bandIds.push(...byKey);
  for (const rest = bandIds.length ? [] : [...byKey]; rest.length; ) {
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
  const arcsFrom = (id: string, menu = false) => input.arcs.filter(a => a.from && a.menu === menu && a.kind !== 'door' && holder(a.from) === id && placed.has(holder(a.to)));
  /** The places an arc from `id` leads to, through action dots: the walk between two places. */
  const reach = (id: string, seen = new Set<string>(), menu = false): string[] =>
    arcsFrom(id, menu).flatMap(a => {
      const to = holder(a.to);
      if (!isAction(to)) return [to];
      if (seen.has(to)) return [];
      seen.add(to);
      return reach(to, seen);
    });
  const edgesOf = (menu: boolean): Array<[string, string]> => placedIds.filter(id => !isAction(id)).flatMap(id => [...new Set(reach(id, new Set(), menu))].filter(t => t !== id).map(t => [id, t] as [string, string]));
  const cardEdges = edgesOf(false), menuCardEdges = edgesOf(true);
  /** The places that lead to `id`, back through action dots: an action that only another action leads to has them too. */
  const from = (id: string, seen: Set<string>): string[] =>
    input.arcs
      .filter(a => a.from && !a.menu && holder(a.to) === id)
      .flatMap(a => {
        const x = holder(a.from!);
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
  const namesInto = (dots: string[]) => input.arcs.filter(a => a.from && dots.includes(a.to) && !isAction(holder(a.from))).map(a => nameWidth(a));
  let top = PAD;
  // Columns: one walk over every place of the map, from its start, so the surfaces share their columns and an arc from
  // one surface to the next keeps going right (APP_MAP.md, section 6: layers by distance from the doors). An action dot
  // sits after the column of the place before it.
  const allCards = placedIds.filter(id => !isAction(id));
  const firstStart = [input.start, ...input.mainDoors].find(id => id && allCards.includes(id));
  const col = walkRanks(allCards, cardEdges, firstStart ? [firstStart] : [], id => input.mainDoors.includes(id), menuCardEdges);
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

  const packs: Array<{ ids: string[]; zones: ZoneFrame[]; band: SurfaceBand }> = [];
  for (const b of bandIds) {
    const zoneStart = zones.length;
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
      const tall = Math.max(...own.map(id => cardSize(nodes.get(id)!).h));
      return { key, own, c0, c1, zone, h: (rows - 1) * ROW + tall + LABEL_H + (zone ? ZONE_HEAD + ZONE_PAD : 0) };
    });
    const centre = new Map<string, number>();
    // Order: groups by their first column, then by the height of the places that lead in, as they are placed.
    const leadIn = (g: (typeof groups)[number]) => {
      const own = new Set(g.own);
      return mean(cardEdges.filter(([x, y]) => own.has(y) && !own.has(x) && centre.has(x)).map(([x]) => centre.get(x)!), Infinity);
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
          const lead = (id: string) => mean(cardEdges.filter(([x, t]) => t === id && centre.has(x)).map(([x]) => centre.get(x)!), Infinity);
          return lead(p) - lead(q) || byTitle(nodes.get(p)!, nodes.get(q)!);
        });
        list.forEach((id, r) => {
          const { w, h } = cardSize(nodes.get(id)!);
          boxes.set(id, { x: colX[c], y: oy + r * ROW, w, h, shape: 'card' });
          centre.set(id, oy + r * ROW + h / 2);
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
    // Fewer crossings: sweep the columns a few times, and in each group order the places of a column by the mean
    // height of the places they join, both ways (the barycenter step of a layered layout). A group keeps its rows; only
    // the order in them changes, and an order stays only when the arcs of the band cross less.
    const inBand = new Set(cards);
    const bandEdges = cardEdges.filter(([a, b]) => inBand.has(a) && inBand.has(b) && col.get(a) !== col.get(b));
    const crossings = () => {
      const seg = bandEdges.map(([a, b]) => {
        const [p, q] = col.get(a)! < col.get(b)! ? [a, b] : [b, a];
        return [col.get(p)!, centre.get(p)!, col.get(q)!, centre.get(q)!] as const;
      });
      let n = 0;
      for (let i = 0; i < seg.length; i++)
        for (let j = i + 1; j < seg.length; j++) {
          const [a, b] = [seg[i], seg[j]];
          if (a[0] !== b[0] || a[2] !== b[2]) continue;
          if ((a[1] - b[1]) * (a[3] - b[3]) < 0) n++;
        }
      return n;
    };
    const slotsOf = (ids: string[]) => ids.map(id => boxes.get(id)!.y).sort((p, q) => p - q);
    for (let sweep = 0; sweep < 4; sweep++) {
      for (const pg of placedGroups) {
        for (let c = pg.g.c0; c <= pg.g.c1; c++) {
          const ids = pg.g.own.filter(id => col.get(id) === c);
          if (ids.length < 2) continue;
          const before = crossings();
          const old = ids.map(id => [id, boxes.get(id)!, centre.get(id)!] as const);
          const key = (id: string) => mean(cardEdges.filter(([x, y]) => (x === id || y === id) && x !== y).map(([x, y]) => centre.get(x === id ? y : x)).filter((v): v is number => v !== undefined), centre.get(id)!);
          const slots = slotsOf(ids);
          [...ids].sort((p, q) => key(p) - key(q) || centre.get(p)! - centre.get(q)!).forEach((id, r) => {
            const b = boxes.get(id)!;
            boxes.set(id, { ...b, y: slots[r] });
            centre.set(id, slots[r] + b.h / 2);
          });
          if (crossings() >= before) for (const [id, b, cy] of old) {
            boxes.set(id, b);
            centre.set(id, cy);
          }
        }
      }
    }

    // A place on its own sits level with the middle of the places it leads to, when that spot is free: right to left,
    // so a place with many ways out is not at the top of them.
    for (let c = nCols - 1; c >= 0; c--) {
      for (const pg of placedGroups.filter(x => x.g.c0 === c && !x.g.zone)) {
        const id = pg.g.own[0];
        const ys = cardEdges.filter(([x, y]) => x === id && y !== id && centre.has(y) && (col.get(y) ?? 0) > c).map(([, y]) => centre.get(y)!);
        if (!ys.length) continue;
        const want = Math.max(top, mean(ys, top) - CARD_H / 2);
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
        return { id, y: mean(ys, top + CARD_H / 2) };
      });
      for (const d of here.sort((p, q) => p.y - q.y || p.id.localeCompare(q.id))) {
        const y = Math.max(d.y, floor + DOT_GAP);
        boxes.set(d.id, { x: colX[c] + CARD_W + gaps[c].room, y, w: 0, h: 0, shape: 'dot' });
        floor = y;
        bottom = Math.max(bottom, y + DOT_GAP);
      }
    }
    const xs = members.map(id => boxes.get(id)!).filter(Boolean);
    const x0 = Math.min(...xs.map(x => x.x)), x1 = Math.max(...xs.map(x => x.x + Math.max(x.w, 24)));
    const surfaceBand = { surface: b, title: b === 'other' ? 'Other' : (surfaceTitles.get(b) ?? b), x: x0, y: top, width: x1 - x0, height: bottom - top };
    bands.push(surfaceBand);
    packs.push({ ids: members, zones: zones.slice(zoneStart), band: surfaceBand });
    top = bottom + BAND_GAP;
  }
  packBands(packs, boxes);

  const placedNodes: PlacedNode[] = input.nodes.map(n => ({ ...n, box: boxes.get(n.id), wireframe: wireframeOf(n, input.arcs) }));
  const right = Math.max(PAD, ...[...boxes.values()].map(b => b.x + b.w));
  return {
    details: input.details,
    nodes: placedNodes,
    arcs: input.arcs,
    start: input.start,
    mainDoors: input.mainDoors,
    surfaceDoors: input.surfaceDoors,
    bands,
    zones,
    copies: [],
    copyOf: {},
    width: right + PAD,
    height: Math.max(PAD, ...bands.map(b => b.y + b.height)) + PAD,
    flows: input.flows,
    roles: input.roles,
    surfaces: input.surfaces,
  };
}

