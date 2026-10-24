/**
 * Where each control of a screen is on its screenshot. A control picture is cut from the same page at the same scale,
 * so it shows again, pixel for pixel, in the screenshot: a search on small grey copies finds it, then a search close
 * by on larger copies places it. A control that the screenshot does not show (below the fold, or changed) has no place.
 */

/** A grey picture: one value (0–255) for each pixel, row by row. */
export interface Grey {
  w: number;
  h: number;
  v: Uint8Array | Float32Array | number[];
}

/** Where the template fits best in the picture, and how far off each pixel is there on average (0–255). */
export function bestFit(page: Grey, tpl: Grey, near?: { x: number; y: number; r: number }): { x: number; y: number; diff: number } | null {
  if (tpl.w > page.w || tpl.h > page.h || tpl.w === 0 || tpl.h === 0) return null;
  const [x0, x1] = near ? [Math.max(0, near.x - near.r), Math.min(page.w - tpl.w, near.x + near.r)] : [0, page.w - tpl.w];
  const [y0, y1] = near ? [Math.max(0, near.y - near.r), Math.min(page.h - tpl.h, near.y + near.r)] : [0, page.h - tpl.h];
  let best: { x: number; y: number; sum: number } | null = null;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      let sum = 0;
      // Stop as soon as this place is worse than the best one.
      for (let j = 0; j < tpl.h && (!best || sum < best.sum); j++) {
        const row = (y + j) * page.w + x;
        const trow = j * tpl.w;
        for (let i = 0; i < tpl.w; i++) sum += Math.abs(page.v[row + i] - tpl.v[trow + i]);
      }
      if (!best || sum < best.sum) best = { x, y, sum };
    }
  return best && { x: best.x, y: best.y, diff: best.sum / (tpl.w * tpl.h) };
}

/** A box on the screenshot, as parts of its width and height (0–1). */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How far off a found control can be, on average, and still count as found. */
const MAX_DIFF = 14;

/** The place of a control picture on a screenshot, from grey copies of both at two sizes. */
export function findSpot(small: { page: Grey; tpl: Grey; k: number }, large: { page: Grey; tpl: Grey; k: number }): Spot | null {
  const coarse = bestFit(small.page, small.tpl);
  if (!coarse) return null;
  const scale = small.k / large.k;
  const fine = bestFit(large.page, large.tpl, { x: Math.round(coarse.x * scale), y: Math.round(coarse.y * scale), r: Math.ceil(scale) + 2 });
  if (!fine || fine.diff > MAX_DIFF) return null;
  return { x: fine.x / large.page.w, y: fine.y / large.page.h, w: large.tpl.w / large.page.w, h: large.tpl.h / large.page.h };
}

/** A grey copy of a picture, `k` times smaller. */
function grey(img: HTMLImageElement, k: number): Grey | null {
  const [w, h] = [Math.max(1, Math.round(img.naturalWidth / k)), Math.max(1, Math.round(img.naturalHeight / k))];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const v = new Uint8Array(w * h);
  for (let i = 0; i < v.length; i++) v[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
  return { w, h, v };
}

const loaded = new Map<string, Promise<HTMLImageElement | null>>();
function load(src: string) {
  let p = loaded.get(src);
  if (!p) {
    p = new Promise((done) => {
      const img = new Image();
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = src;
    });
    loaded.set(src, p);
  }
  return p;
}

const found = new Map<string, Spot | null>();
/** The places of the controls on a screenshot, by id. What was found once is kept. */
export async function findControls(shot: string, controls: ReadonlyArray<{ id: string; src: string }>): Promise<Map<string, Spot>> {
  const out = new Map<string, Spot>();
  const page = await load(shot);
  if (!page || typeof document === 'undefined') return out;
  const [ps, pl] = [grey(page, 8), grey(page, 4)];
  if (!ps || !pl) return out;
  for (const c of controls) {
    const key = `${shot}|${c.src}`;
    if (!found.has(key)) {
      const img = await load(c.src);
      const [ts, tl] = img ? [grey(img, 8), grey(img, 4)] : [null, null];
      found.set(key, ts && tl ? findSpot({ page: ps, tpl: ts, k: 8 }, { page: pl, tpl: tl, k: 4 }) : null);
    }
    const spot = found.get(key);
    if (spot) out.set(c.id, spot);
  }
  return out;
}
