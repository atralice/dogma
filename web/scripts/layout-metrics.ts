// Numbers for how readable the layout of an app map is: crossings, arcs over cards, arc length, and the shape.
// Usage: node --conditions=import --require ./scripts/test-setup.cjs --import tsx scripts/layout-metrics.ts <repo> [--json]
// Lower is better for each count. Arcs are read as the straight lines between their ports (arcPoints), so the numbers
// compare two layouts of one map; they are not the exact curves on the screen.
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join, resolve } from 'path';
import { loadMap, type VirtualFS } from '@appmap/core';
import { arcPoints, crossings as cardsCrossed, overCards, type Box } from '@appmap/ui/app-map';
import { buildAppMapView } from '@/lib/app-map';

const args = process.argv.slice(2);
const target = resolve(args.find(a => !a.startsWith('--')) ?? '.');
const fs: VirtualFS = {
  async readFile(p) { return existsSync(p) ? readFileSync(p, 'utf-8') : null; },
  async exists(p) { return existsSync(p); },
  async readDir(p) { return existsSync(p) ? readdirSync(p) : []; },
};

type Point = { x: number; y: number };
type Seg = [Point, Point];
const cross = ([a, b]: Seg, [c, d]: Seg) => {
  const o = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  const shared = [a, b].some(p => [c, d].some(q => Math.hypot(p.x - q.x, p.y - q.y) < 1));
  return !shared && o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};
/** A segment goes through the inside of a box (a margin in from its edges). */
const through = ([a, b]: Seg, box: Box) => {
  const m = 6, [x0, y0, x1, y1] = [box.x + m, box.y + m, box.x + box.w - m, box.y + box.h - m];
  for (let k = 1; k < 20; k++) {
    const x = a.x + ((b.x - a.x) * k) / 20, y = a.y + ((b.y - a.y) * k) / 20;
    if (x > x0 && x < x1 && y > y0 && y < y1) return true;
  }
  return false;
};

async function main() {
  const map = await loadMap(fs, join(target, '.map'));
  const view = buildAppMapView(map);
  const byId = new Map(view.nodes.map(n => [n.id, n]));
  // The box that draws a node: its own, else its screen's (a state, or an action in a stack).
  const boxOf = (id: string): Box | undefined =>
    byId.get(id)?.box ?? (byId.get(id)?.screen ? byId.get(byId.get(id)!.screen!)?.box : undefined) ?? view.copies.find(c => c.key === id)?.box;
  const cards = view.nodes.filter(n => n.box?.shape === 'card');
  const lines: Array<{ id: string; kind: string; segs: Seg[]; pts: Array<{ x: number; y: number }>; from: string; to: string }> = [];
  for (const a of view.arcs) {
    if (!a.from || a.menu || a.kind === 'door') continue;
    const copy = view.copyOf?.[a.id];
    const p = boxOf(a.from), q = copy ? view.copies.find(c => c.key === copy)?.box : boxOf(a.to);
    if (!p || !q || p === q) continue;
    // As the map draws it: a level line that would cross a card bows over it.
    const ends = new Set([p, q]);
    const pts = overCards(arcPoints(p, q), cards.map(c => c.box!).filter(b => !ends.has(b)));
    const segs = pts.slice(1).map((pt, i) => [pts[i], pt] as Seg);
    lines.push({ id: a.id, kind: a.error ? 'error' : a.kind === 'side-effect' ? 'side-effect' : 'move', segs, pts, from: a.from, to: a.to });
  }
  const count = (pick: (k: string) => boolean) => {
    const ls = lines.filter(l => pick(l.kind));
    let crossings = 0, overCards = 0, length = 0;
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) if (ls[i].segs.some(s => ls[j].segs.some(t => cross(s, t)))) crossings++;
    for (const l of ls) {
      const ends = new Set([boxOf(l.from), boxOf(l.to)]);
      // On the curve that the map draws through the points.
      if (cardsCrossed(l.pts, cards.filter(c => !ends.has(c.box)).map(c => c.box!)) > 0) overCards++;
      length += l.segs.reduce((s, [a, b]) => s + Math.hypot(b.x - a.x, b.y - a.y), 0);
    }
    return { arcs: ls.length, crossings, overCards, meanLength: Math.round(length / Math.max(1, ls.length)) };
  };
  // Things that sit on each other: a card with its name under it, a copy, a dot.
  const LABEL_H = 36;
  const things: Array<{ id: string; b: Box }> = [
    ...cards.map(c => ({ id: c.id, b: { ...c.box!, h: c.box!.h + LABEL_H } })),
    ...(view.copies ?? []).map(c => ({ id: c.key, b: c.box.shape === 'dot' ? { ...c.box, x: c.box.x - 8, y: c.box.y - 8, w: 16, h: 16 } : { ...c.box, h: c.box.h + 24 } })),
    ...view.nodes.filter(n => n.box?.shape === 'dot').map(n => ({ id: n.id, b: { ...n.box!, x: n.box!.x - 8, y: n.box!.y - 8, w: 16, h: 16 } })),
  ];
  const overlaps: string[] = [];
  for (let i = 0; i < things.length; i++)
    for (let j = i + 1; j < things.length; j++) {
      const [a, b] = [things[i].b, things[j].b];
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) overlaps.push(`${things[i].id} / ${things[j].id}`);
    }
  const out = {
    overlaps: overlaps.length,
    width: Math.round(view.width), height: Math.round(view.height), aspect: +(view.width / view.height).toFixed(2),
    cards: cards.length, copies: view.copies?.length ?? 0, dots: view.nodes.filter(n => n.box?.shape === 'dot').length,
    moves: count(k => k === 'move'), errors: count(k => k === 'error'), sideEffects: count(k => k === 'side-effect'), all: count(() => true),
  };
  console.log(args.includes('--json') ? JSON.stringify(out) : out);
  if (args.includes('--roles')) {
    // How each role uses the app: every screen the role has must be reachable from where it lands, through arcs the
    // role can take (not locked for it), doors and their checks included. A screen no walk reaches is a gap: PASS or FAIL.
    const has = (id: string, role: string) => {
      const r = byId.get(id)?.roles ?? [];
      return r.length === 0 || r.includes(role);
    };
    const holderOf = (id: string) => byId.get(id)?.screen ?? id;
    for (const role of view.roles.map(r => r.id)) {
      const seen = new Set<string>(view.start ? [view.start] : []);
      // Where the role comes in: the start (login) and the main doors it has. The rest is by walking: links, menus, the
      // outcomes of actions, and the checks of doors. A screen that only its typed address reaches does not pass.
      for (const id of view.mainDoors) if (has(id, role)) seen.add(id);
      const queue = [...seen];
      while (queue.length) {
        const at = queue.shift()!;
        // A door goes through its check: the check's outcomes (a 404, a login) are reachable too.
        for (const a of view.arcs) if (a.kind === 'door' && a.to === at && a.via && !seen.has(a.via)) { seen.add(a.via); queue.push(a.via); }
        for (const a of view.arcs) {
          if (!a.from || holderOf(a.from) !== holderOf(at) && a.from !== at) continue;
          if (a.lock.length && !a.lock.includes(role)) continue;
          for (const t of [a.to, holderOf(a.to)]) if (!seen.has(t)) { seen.add(t); queue.push(t); }
        }
      }
      const screens = view.nodes.filter(n => n.kind === 'screen' && n.roles.includes(role));
      const lost = screens.filter(n => !seen.has(n.id));
      const flows = view.flows.filter(f => f.steps.some(id => byId.get(holderOf(id))?.roles.includes(role)));
      // A screen with an address that no walk reaches is reached by typing it (an internal page): said, not a gap.
      const typed = lost.filter(n => n.address), gaps = lost.filter(n => !n.address);
      console.log(
        `role ${role}: ${screens.length} screens, ${flows.length} flows. ${gaps.length ? 'FAIL, no way in: ' + gaps.map(n => n.id).join(', ') : 'PASS'}` +
          (typed.length ? `. Reached only by typing the address: ${typed.map(n => n.id).join(', ')}` : ''),
      );
    }
  }
  if (args.includes('--overlaps')) for (const o of overlaps) console.log('overlap', o);
  if (args.includes('--bands')) {
    // The arcs whose two ends are in different surfaces: the copies should leave none.
    const bandOf = (b?: Box) => b && view.bands.find(x => b.x >= x.x - 1 && b.x <= x.x + x.width + 1 && b.y >= x.y - 1 && b.y <= x.y + x.height + 1)?.surface;
    for (const l of lines) {
      const copy = view.copyOf?.[l.id];
      const [p, q] = [bandOf(boxOf(l.from)), bandOf(copy ? view.copies.find(c => c.key === copy)?.box : boxOf(l.to))];
      if (p !== q) console.log('cross', l.kind.padEnd(11), `${l.from} (${p}) -> ${l.to} (${q})`);
    }
  }
  if (args.includes('--over')) {
    // The arcs that go through a card that is not one of their ends.
    for (const l of lines) {
      const ends = new Set([boxOf(l.from), boxOf(l.to)]);
      const hit = cards.filter(c => !ends.has(c.box) && cardsCrossed(l.pts, [c.box!]) > 0);
      if (hit.length) console.log(l.kind.padEnd(11), `${l.from} -> ${l.to}`, 'over', hit.map(c => c.id).join(', '));
    }
  }
  if (args.includes('--top')) {
    // The arcs that cross the most others: where the layout hurts.
    const per = lines.map(l => ({ arc: `${l.from} -> ${l.to}`, kind: l.kind, n: lines.filter(m => m !== l && l.segs.some(s => m.segs.some(t => cross(s, t)))).length }));
    for (const r of per.sort((a, b) => b.n - a.n).slice(0, 25)) console.log(String(r.n).padStart(4), r.kind.padEnd(11), r.arc);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
