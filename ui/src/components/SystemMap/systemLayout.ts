// Where each box of the System page (D-68) goes: the apps in the first column, the modules in the columns after it,
// one column for each step down the chain of uses, and the data sources and services in the last column. In each
// column the boxes are in the order of what they connect to, so few lines cross.

export type SystemNodeKind = 'app' | 'module' | 'data' | 'service';
export type SystemArcKind = 'uses' | 'reads' | 'writes' | 'reads-writes' | 'calls';

/** The shape of `systemMap` in @appmap/core. */
export interface SystemData {
  nodes: Array<{ id: string; kind: SystemNodeKind; title: string; what?: string; owner?: 'ours' | 'third-party' }>;
  arcs: Array<{ from: string; to: string; kind: SystemArcKind }>;
}

export interface SystemBox {
  id: string;
  col: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SystemLayout {
  boxes: Map<string, SystemBox>;
  /** The x of each column, and how many there are. */
  cols: number[];
  width: number;
  height: number;
}

export const BOX_W = 208;
export const COL_GAP = 120;
const ROW_GAP = 12;
export const heightOf = (kind: SystemNodeKind) => (kind === 'module' ? 40 : 56);

/** `gap`: the room between two columns. The page makes it as wide as the window lets it. */
export function layoutSystem(data: SystemData, gap = COL_GAP): SystemLayout {
  const kind = new Map(data.nodes.map((n) => [n.id, n.kind]));
  const into = new Map<string, string[]>();
  for (const a of data.arcs) into.set(a.to, [...(into.get(a.to) ?? []), a.from]);
  // A module is one column after the nearest box that uses it: the code has loops of uses, so the nearest, not the
  // farthest. A module that no app reaches is in the first column of modules.
  const rank = new Map<string, number>();
  for (const n of data.nodes) if (n.kind === 'app') rank.set(n.id, 0);
  const modules = data.nodes.filter((n) => n.kind === 'module');
  const isModule = new Set(modules.map((m) => m.id));
  let front = [...rank.keys()];
  while (front.length) {
    const next: string[] = [];
    for (const id of front)
      for (const a of data.arcs)
        if (a.from === id && isModule.has(a.to) && !rank.has(a.to)) {
          rank.set(a.to, rank.get(id)! + 1);
          next.push(a.to);
        }
    front = next;
  }
  for (const m of modules) if (!rank.has(m.id)) rank.set(m.id, 1);
  const last = Math.max(1, ...modules.map((m) => rank.get(m.id)!)) + 1;
  for (const n of data.nodes) if (n.kind === 'data' || n.kind === 'service') rank.set(n.id, last);

  // Each column in order, then sorted a few times by the mean place of the boxes it connects to.
  const columns: string[][] = Array.from({ length: last + 1 }, () => []);
  for (const n of data.nodes) columns[rank.get(n.id)!].push(n.id);
  const near = new Map<string, string[]>();
  for (const a of data.arcs) {
    near.set(a.from, [...(near.get(a.from) ?? []), a.to]);
    near.set(a.to, [...(near.get(a.to) ?? []), a.from]);
  }
  const place = new Map<string, number>();
  const number = () => columns.forEach((c) => c.forEach((id, i) => place.set(id, i / Math.max(1, c.length - 1))));
  number();
  for (let sweep = 0; sweep < 6; sweep++) {
    const order = sweep % 2 ? [...columns.keys()].reverse() : [...columns.keys()];
    for (const c of order) {
      const mean = (id: string) => {
        const ps = (near.get(id) ?? []).filter((o) => rank.get(o) !== c).map((o) => place.get(o)!);
        return ps.length ? ps.reduce((s, p) => s + p, 0) / ps.length : place.get(id)!;
      };
      const m = new Map(columns[c].map((id) => [id, mean(id)]));
      columns[c].sort((p, q) => m.get(p)! - m.get(q)!);
      columns[c].forEach((id, i) => place.set(id, i / Math.max(1, columns[c].length - 1)));
    }
  }

  // Each column is centred on the tallest one.
  const heights = columns.map((c) => c.reduce((s, id) => s + heightOf(kind.get(id)!) + ROW_GAP, -ROW_GAP));
  const height = Math.max(0, ...heights);
  const cols = columns.map((_, i) => i * (BOX_W + gap));
  const boxes = new Map<string, SystemBox>();
  columns.forEach((c, i) => {
    let y = (height - heights[i]) / 2;
    for (const id of c) {
      const h = heightOf(kind.get(id)!);
      boxes.set(id, { id, col: i, x: cols[i], y, w: BOX_W, h });
      y += h + ROW_GAP;
    }
  });
  return { boxes, cols, width: cols[cols.length - 1] + BOX_W, height };
}

/** A box and the boxes one line away from it, both ways: what it uses and what uses it. */
export function neighboursOf(data: SystemData, id: string): Set<string> {
  const out = new Set([id]);
  for (const a of data.arcs) {
    if (a.from === id) out.add(a.to);
    if (a.to === id) out.add(a.from);
  }
  return out;
}

/** The data sources and services that a box reaches through the modules it uses, all the way down. */
export function reachOf(data: SystemData, id: string): string[] {
  const kind = new Map(data.nodes.map((n) => [n.id, n.kind]));
  const seen = new Set([id]);
  const todo = [id];
  while (todo.length) {
    const at = todo.pop()!;
    for (const a of data.arcs)
      if (a.from === at && !seen.has(a.to)) {
        seen.add(a.to);
        todo.push(a.to);
      }
  }
  return [...seen].filter((x) => kind.get(x) === 'data' || kind.get(x) === 'service');
}

/**
 * The points a line goes through from one box to another. A line that skips a column goes through the gap between two
 * boxes of each column it crosses, nearest to where it would cross, so it never runs under a box.
 */
export function systemArcPoints(layout: SystemLayout, from: string, to: string): Array<{ x: number; y: number }> {
  const [p, q] = [layout.boxes.get(from)!, layout.boxes.get(to)!];
  // A module that uses one in its own column, or in a column before it (a loop in the code): out of its left side and
  // into the right side of the other, bowed out into the gap.
  if (q.col <= p.col) {
    const [a, b] = [{ x: p.x, y: p.y + p.h / 2 }, { x: q.x + q.w, y: q.y + q.h / 2 }];
    return q.col === p.col ? [{ x: p.x + p.w, y: a.y }, { x: p.x + p.w + 28, y: (a.y + b.y) / 2 }, b] : [a, b];
  }
  const a = { x: p.x + p.w, y: p.y + p.h / 2 };
  const b = { x: q.x, y: q.y + q.h / 2 };
  const points = [a];
  for (let c = p.col + 1; c < q.col; c++) {
    const x = layout.cols[c];
    const t = (x + BOX_W / 2 - a.x) / Math.max(1, b.x - a.x);
    let y = a.y + (b.y - a.y) * t;
    const inCol = [...layout.boxes.values()].filter((o) => o.col === c).sort((m, n) => m.y - n.y);
    const hit = inCol.find((o) => y > o.y - 4 && y < o.y + o.h + 4);
    // Above or below the box it would cross, whichever is nearer.
    if (hit) y = y - hit.y < hit.y + hit.h - y ? hit.y - 6 : hit.y + hit.h + 6;
    points.push({ x, y }, { x: x + BOX_W, y });
  }
  points.push(b);
  return points;
}
