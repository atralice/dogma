// For each screen of the map, select it (lantern, screens zoom) and measure, in the page: lit lines that run over a card
// or over the name under a card, other than the cards at their two ends.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
// Usage: node scripts/line-overlaps.cjs <repo with .map> <map page URL>, with the preview served (npm run preview:map).
const [repoDir = '.', page = 'http://localhost:5180/r/atralice/gb/map/'] = process.argv.slice(2);
const nodesDir = path.join(repoDir, '.map/nodes');
const ids = fs.readdirSync(nodesDir).filter(f => /^kind: screen$/m.test(fs.readFileSync(path.join(nodesDir, f), 'utf8'))).map(f => f.replace('.yaml', ''));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  let total = 0; const rows = [];
  for (const id of ids) {
    await p.goto(`${page}?node=${id}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(500);
    const out = await p.evaluate(() => {
      const inside = (pt, r, m = 0) => pt.x > r.left - m && pt.x < r.right + m && pt.y > r.top - m && pt.y < r.bottom + m;
      // A card and the text under it, each as wide as it shows.
      const cards = [...document.querySelectorAll('.react-flow__node [data-kind]:not([data-kind="action"])')].flatMap(e => {
        const t = (e.textContent || '').trim().slice(0, 24);
        const parts = [e.firstElementChild ? e.firstElementChild.getBoundingClientRect() : e.getBoundingClientRect()];
        const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          if (!n.textContent.trim() || n.parentElement.closest('[aria-hidden]')) continue;
          const range = document.createRange(); range.selectNodeContents(n);
          const r = range.getBoundingClientRect(), box = n.parentElement.getBoundingClientRect();
          parts.push(new DOMRect(r.left, r.top, Math.max(0, Math.min(r.right, box.right) - r.left), r.height));
        }
        const all = parts.filter(r => r.width > 0 && r.height > 0);
        return [{ t, all, box: all.reduce((a, r) => new DOMRect(Math.min(a.left, r.left), Math.min(a.top, r.top), Math.max(a.right, r.right) - Math.min(a.left, r.left), Math.max(a.bottom, r.bottom) - Math.min(a.top, r.top))) }];
      }).filter(c => c.box.right > 0 && c.box.left < innerWidth && c.box.bottom > 0 && c.box.top < innerHeight);
      const found = [];
      for (const g of document.querySelectorAll('g[data-arc][data-lit="true"]')) {
        const path = g.querySelector('path'); const m = path.getScreenCTM(); if (!m) continue;
        const len = path.getTotalLength(); if (!len) continue;
        const pts = [];
        for (let i = 0; i <= 60; i++) { const q = path.getPointAtLength((len * i) / 60); pts.push({ x: m.a * q.x + m.c * q.y + m.e, y: m.b * q.x + m.d * q.y + m.f }); }
        const [s, e] = [pts[0], pts[pts.length - 1]];
        for (const c of cards) {
          // The cards at the ends of the line, with their names.
          if (inside(s, c.box, 10) || inside(e, c.box, 10)) continue;
          const hits = pts.filter(pt => c.all.some(r => inside(pt, r, -2))).length;
          if (hits >= 2) found.push(`${g.dataset.arc} | ${c.t}`);
        }
      }
      return found;
    });
    total += out.length;
    if (out.length) rows.push(`${id}: ${out.join('; ')}`);
  }
  console.log(`screens ${ids.length}, lines over cards ${total} ${total ? 'FAIL' : 'PASS'}`);
  process.exitCode = total ? 1 : 0;
  for (const x of rows) console.log(x);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
