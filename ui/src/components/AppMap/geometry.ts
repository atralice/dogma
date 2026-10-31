import type { Point } from '../Map/Map.js';

// The geometry of the app map that the components share with the web app: where a line runs between two places,
// and where the names of lines go. Pure functions, so the gallery and the map draw parts of the map the same way.

/** About the height of a row of places: a dot that close below or above a card still forks into its side. */
const ROW_HINT = 175;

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
 * back bows over both boxes; one that stays in its column bows out to the right. `lane` spreads two arcs between the same boxes apart, so each
 * control keeps its own arc (brief, rule 1 of arcs).
 */
export function arcPoints(from: Box, to: Box, lane = 0): Point[] {
  const dy = lane * 16;
  const mid = (b: Box) => (b.shape === 'dot' ? { x: b.x, y: b.y + dy } : { x: b.x + b.w / 2, y: b.y + b.h / 2 + dy });
  const a = mid(from), c = mid(to);
  const exit = from.shape === 'dot' ? a : { x: from.x + from.w, y: a.y };
  const enter = to.shape === 'dot' ? c : { x: to.x, y: c.y };
  if (enter.x - exit.x >= 24) return [exit, enter];
  // One above the other: leave from the bottom and come in from the top (or the other way), so the line crosses
  // neither card. It leaves at the right of the bottom edge: the name and the address are under the left of a card.
  if (from.shape === 'card' && to.shape === 'card' && Math.abs(a.x - c.x) < from.w + 40 && Math.abs(a.x - c.x) >= 24) {
    if (to.y > from.y + from.h + 40) return vertical([{ x: from.x + from.w - 18 + dy, y: from.y + from.h }, { x: c.x + dy, y: to.y }]);
    // Up into a card: into its right side, low, as its name is under it.
    if (to.y + to.h + 40 < from.y) {
      const end = { x: to.x + to.w, y: to.y + to.h - 10 - Math.abs(dy) / 2 };
      return [{ x: a.x + dy, y: from.y }, { x: end.x + 36, y: end.y + 24 }, end];
    }
  }
  // In the same column: bow out to the right, so the line does not cross the cards between the two.
  if (Math.abs(a.x - c.x) < 24) {
    const side = (b: Box, p: Point) => (b.shape === 'dot' ? p : { x: b.x + b.w, y: p.y });
    const s = side(from, a), e = side(to, c);
    return [s, { x: Math.max(s.x, e.x) + 44 + Math.abs(lane) * 14, y: (s.y + e.y) / 2 }, e];
  }
  // From an action dot back to the card just before it (a branch back to the screen, or to a state in its closed
  // stack): into the lower right side of the card, so the line forks at the dot and crosses nothing.
  if (from.shape === 'dot' && to.shape === 'card' && from.x > to.x + to.w && from.x - to.x - to.w < 420 && Math.abs(from.y - (to.y + to.h / 2)) < 4 * ROW_HINT)
    return [{ x: from.x, y: from.y }, { x: to.x + to.w, y: Math.min(to.y + to.h - 8, to.y + to.h * 0.72 + dy) }];
  // Back to another row: leave from the left side and come in from the right side, through the gap between them. It
  // keeps to the lower half of the sides, so its arrow does not sit on the arcs that leave from the middle.
  if (from.shape === 'card' && Math.abs(a.y - c.y) > from.h && to.x + to.w < from.x)
    return [
      { x: from.x, y: Math.min(from.y + from.h - 8, a.y + from.h / 5) },
      to.shape === 'dot' ? c : { x: to.x + to.w, y: Math.min(to.y + to.h - 8, c.y + to.h / 5) },
    ];
  // Back in one row: leave from the top, bow over both, and come in from the top. Under a card are its name, its address and
  // the pointer, so a line there would cross them (sheet 3 draws Back over the top too).
  const top = (b: Box, p: Point) => (b.shape === 'dot' ? p : { x: p.x, y: b.y });
  const s = top(from, a), e = top(to, c);
  const high = Math.min(s.y, e.y) - 38 - Math.abs(lane) * 12;
  return [s, { x: (s.x + e.x) / 2, y: high }, e];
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

const verticalRoutes = new WeakSet<readonly Point[]>();
const vertical = (points: Point[]) => {
  verticalRoutes.add(points);
  return points;
};
/** A line that arcPoints routes from the bottom of a card to the top of another: it leaves and arrives up and down. */
export const isVertical = (points: readonly Point[]) => verticalRoutes.has(points);
/** Mark points as an upright line, as arcPoints does, after they are moved. */
export const asVertical = (points: Point[]) => vertical(points);

/**
 * The curve that the map draws through the points of a line, as cubic pieces (start, control, control, end). Two points:
 * an S that leaves and comes in level, or upright for a steep or upright line. More: a smooth curve through each point.
 */
export function curveOf(p: readonly Point[], vertical = false): Array<[Point, Point, Point, Point]> {
  if (p.length < 2) return [];
  if (p.length === 2) {
    const [a, b] = p;
    if (vertical || Math.abs(b.y - a.y) > Math.abs(b.x - a.x) * 1.4) {
      const my = (a.y + b.y) / 2;
      return [[a, { x: a.x, y: my }, { x: b.x, y: my }, b]];
    }
    const mx = (a.x + b.x) / 2;
    return [[a, { x: mx, y: a.y }, { x: mx, y: b.y }, b]];
  }
  return p.slice(0, -1).map((p1, i) => {
    const p0 = p[i - 1] ?? p1, p2 = p[i + 1], p3 = p[i + 2] ?? p2;
    return [p1, { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }, { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }, p2];
  });
}

/** Points along the drawn curve of a line, 12 to a piece. */
function along(points: readonly Point[], vertical = false): Point[] {
  const out: Point[] = [points[0]];
  for (const [a, b, c, d] of curveOf(points, vertical))
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, u = 1 - t;
      out.push({ x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y });
    }
  return out;
}

/**
 * A straight, level line that would cross a card on its way bows over the cards it crosses, as "sends the email" does
 * on sheet 7. Other lines keep their points.
 */
/** The cards, with the name under each, that the straight line from a to b crosses. */
function cardsOn(a: Point, b: Point, cards: readonly Box[], labelH: number) {
  return cards.filter((c) => {
    const [x0, x1, y0, y1] = [c.x - 4, c.x + c.w + 4, c.y - 4, c.y + c.h + labelH];
    // Most cards are nowhere near the line: a card outside its box is not hit.
    if (Math.max(a.x, b.x) <= x0 || Math.min(a.x, b.x) >= x1 || Math.max(a.y, b.y) <= y0 || Math.min(a.y, b.y) >= y1) return false;
    for (let i = 1; i <= 15; i++) {
      const [x, y] = [a.x + ((b.x - a.x) * i) / 16, a.y + ((b.y - a.y) * i) / 16];
      if (x > x0 && x < x1 && y > y0 && y < y1) return true;
    }
    return false;
  });
}

/** The cards that the drawn curve of a line crosses. */
function cardsAlong(points: readonly Point[], cards: readonly Box[], labelH: number): Box[] {
  const c = along(points, isVertical(points));
  return [...new Set(c.slice(1).flatMap((q, i) => cardsOn(c[i], q, cards, labelH)))];
}

/** How many cards the drawn curve of a line crosses. */
export function crossings(points: readonly Point[], cards: readonly Box[], labelH = 36) {
  return cardsAlong(points, cards, labelH).length;
}

export function overCards(points: Array<{ x: number; y: number }>, cards: Box[], labelH = 36) {
  if (points.length !== 2 && points.length !== 3) return points;
  const [p, q] = [points[0], points[points.length - 1]];
  // A line with a bend already (a way back to an earlier column) keeps it where it crosses nothing. The test is on the
  // curve that the map draws, not on the straight lines between the points.
  const bend = points.length === 3 ? points[1] : null;
  const crossed = cardsAlong(points, cards, labelH);
  if (!crossed.length) return points;
  // Over the cards it crosses, or under them when that is nearer: the side whose bend crosses no card wins.
  const mid = bend?.x ?? (p.x + q.x) / 2;
  const over = { x: mid, y: Math.min(...crossed.map((b) => b.y)) - 34 };
  const under = { x: mid, y: Math.max(...crossed.map((b) => b.y + b.h + labelH)) + 34 };
  const cost = (w: Point) => cardsAlong([p, w, q], cards, labelH).length;
  const level = Math.abs(q.y - p.y) <= Math.abs(q.x - p.x);
  // Clear of every card between the two ends, when the nearer bends still cross one.
  const between = cards.filter((c) => c.x + c.w > Math.min(p.x, q.x) && c.x < Math.max(p.x, q.x));
  const top = { x: mid, y: Math.min(over.y, ...between.map((c) => c.y - 34)) };
  const bottom = { x: mid, y: Math.max(under.y, ...between.map((c) => c.y + c.h + labelH + 34)) };
  // The bend can also stand near either end, so the line drops onto its card past the cards in between.
  // Or a quarter of the way along, where the cards in between leave a gap.
  const near = [Math.max(p.x, q.x) - 60, Math.min(p.x, q.x) + 60, (3 * p.x + q.x) / 4, (p.x + 3 * q.x) / 4];
  const sides = [over, under, top, bottom, ...near.flatMap((x) => [over, under, top, bottom].map((b) => ({ x, y: b.y })))].map((w) => ({ w, c: cost(w) }));
  sides.sort((a, b) => a.c - b.c || (level ? a.w.y - b.w.y : Math.abs(a.w.y - (p.y + q.y) / 2) - Math.abs(b.w.y - (p.y + q.y) / 2)));
  return [p, sides[0].w, q];
}
