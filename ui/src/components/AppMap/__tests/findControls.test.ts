import { bestFit, findSpot, type Grey } from '../findControls.js';

/** A grey picture with a pattern in it, the rest noise-free grey. */
const picture = (w: number, h: number, at: { x: number; y: number }, tpl: Grey): Grey => {
  const v = new Array<number>(w * h).fill(200);
  for (let j = 0; j < tpl.h; j++) for (let i = 0; i < tpl.w; i++) v[(at.y + j) * w + at.x + i] = tpl.v[j * tpl.w + i];
  return { w, h, v };
};
const pattern = (w: number, h: number): Grey => ({ w, h, v: Array.from({ length: w * h }, (_, i) => ((i * 37) % 251) + (i % w < w / 2 ? 0 : 3)) });
/** Half the size: the mean of each 2×2 block. */
const half = (g: Grey): Grey => {
  const [w, h] = [Math.floor(g.w / 2), Math.floor(g.h / 2)];
  const v = Array.from({ length: w * h }, (_, i) => {
    const [x, y] = [(i % w) * 2, Math.floor(i / w) * 2];
    return (g.v[y * g.w + x] + g.v[y * g.w + x + 1] + g.v[(y + 1) * g.w + x] + g.v[(y + 1) * g.w + x + 1]) / 4;
  });
  return { w, h, v };
};

describe('findControls', () => {
  it('finds a control picture where it is on the screenshot', () => {
    const tpl = pattern(12, 6);
    const page = picture(80, 60, { x: 30, y: 40 }, tpl);
    expect(bestFit(page, tpl)).toEqual({ x: 30, y: 40, diff: 0 });
  });

  it('places the control from a coarse search, as parts of the screenshot', () => {
    const tpl = pattern(16, 8);
    const page = picture(96, 64, { x: 40, y: 24 }, tpl);
    const spot = findSpot({ page: half(page), tpl: half(tpl), k: 2 }, { page, tpl, k: 1 });
    expect(spot).toEqual({ x: 40 / 96, y: 24 / 64, w: 16 / 96, h: 8 / 64 });
  });

  it('finds no place for a control that the screenshot does not show', () => {
    const tpl = pattern(16, 8);
    const page: Grey = { w: 96, h: 64, v: new Array(96 * 64).fill(20) };
    expect(findSpot({ page: half(page), tpl: half(tpl), k: 2 }, { page, tpl, k: 1 })).toBeNull();
  });
});
