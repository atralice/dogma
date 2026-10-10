import type { Point } from '../Map/Map.js';

// The geometry of the app map that the components share with the web app: where a line runs between two places,
// and where the names of lines go. Pure functions, so the gallery and the map draw parts of the map the same way.

export interface Box {
  x: number;
  y: number;
  w: number;
  /** Height of the card; the name and the address sit under it. Zero for an action dot. */
  h: number;
  /** A card, or a dot whose centre is (x, y). */
  shape: 'card' | 'dot';
}

/**
 * The points of a line from one box to another. A card joins on its sides, a dot at its centre. A line that goes
 * back or stays in its column dips under both boxes. `lane` spreads two arcs between the same boxes apart, so each
 * control keeps its own arc (brief, rule 1 of arcs).
 */
export function arcPoints(from: Box, to: Box, lane = 0): Point[] {
  const dy = lane * 16;
  const mid = (b: Box) => (b.shape === 'dot' ? { x: b.x, y: b.y + dy } : { x: b.x + b.w / 2, y: b.y + b.h / 2 + dy });
  const a = mid(from), c = mid(to);
  const exit = from.shape === 'dot' ? a : { x: from.x + from.w, y: a.y };
  const enter = to.shape === 'dot' ? c : { x: to.x, y: c.y };
  if (enter.x - exit.x >= 24) return [exit, enter];
  // In the same column: bow out to the right, so the line does not cross the cards between the two.
  if (Math.abs(a.x - c.x) < 24) {
    const side = (b: Box, p: Point) => (b.shape === 'dot' ? p : { x: b.x + b.w, y: p.y });
    const s = side(from, a), e = side(to, c);
    return [s, { x: Math.max(s.x, e.x) + 44 + Math.abs(lane) * 14, y: (s.y + e.y) / 2 }, e];
  }
  // Back: leave from the bottom, dip under both, and come in from the bottom.
  const bottom = (b: Box, p: Point) => (b.shape === 'dot' ? p : { x: p.x, y: b.y + b.h });
  const s = bottom(from, a), e = bottom(to, c);
  const low = Math.max(s.y, e.y) + 46 + Math.abs(lane) * 12;
  return [s, { x: (s.x + e.x) / 2, y: low }, e];
}

/**
 * Moves arc labels apart so that no two of them cover each other: each label keeps its place on its line when it can,
 * else it moves down a step at a time. `width` estimates a label from its text.
 */
export function spreadLabels<T extends { at: Point; text: string }>(labels: readonly T[]): T[] {
  const W = (text: string) => Math.min(200, 28 + text.length * 7);
  const H = 24;
  const placed: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  return [...labels]
    .sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x)
    .map(l => {
      const w = W(l.text);
      let y = l.at.y;
      const hits = (yy: number) => placed.some(r => l.at.x - w / 2 < r.x1 && r.x0 < l.at.x + w / 2 && yy - H / 2 < r.y1 && r.y0 < yy + H / 2);
      for (let i = 0; i < 12 && hits(y); i++) y += H + 2;
      placed.push({ x0: l.at.x - w / 2, y0: y - H / 2, x1: l.at.x + w / 2, y1: y + H / 2 });
      return { ...l, at: { x: l.at.x, y } };
    });
}
