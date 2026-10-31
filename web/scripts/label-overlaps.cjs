// For each screen of the map, select it (lantern, screens zoom) and measure, in the page: lit arc names that overlap
// each other, and lit arc names that cover a card (its picture) or the name under a card.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
// Usage: node scripts/label-overlaps.cjs <repo with .map> <map page URL>, with the preview served (npm run preview:map).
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
    const r = await p.evaluate(() => {
      const rect = e => e.getBoundingClientRect();
      const vis = x => x.width > 0 && x.height > 0 && x.right > 0 && x.bottom > 0 && x.left < innerWidth && x.top < innerHeight;
      const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const labels = [...document.querySelectorAll('button[data-control][data-lit="true"]')].filter(e => !e.closest('[data-tray-row]')).map(e => ({ t: e.textContent.trim(), r: rect(e) })).filter(l => vis(l.r));
      // A card: the card itself (its first child), and each line of text under it, as wide as the text.
      const textRects = root => {
        const out = [];
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let t = w.nextNode(); t; t = w.nextNode()) {
          if (!t.textContent.trim() || t.parentElement.closest('button[data-control], [aria-hidden]')) continue;
          const range = document.createRange(); range.selectNodeContents(t);
          // Text cut with an ellipsis shows only inside its element.
          const r = range.getBoundingClientRect(), box = t.parentElement.getBoundingClientRect();
          out.push(new DOMRect(r.left, r.top, Math.max(0, Math.min(r.right, box.right) - r.left), r.height));
        }
        return out;
      };
      const cards = [...document.querySelectorAll('[data-kind]')].flatMap(e => {
        const t = (e.textContent || '').trim().slice(0, 24);
        const card = e.firstElementChild ? rect(e.firstElementChild) : rect(e);
        return [{ t, r: card }, ...textRects(e).map(r => ({ t: t + ' (name)', r }))];
      }).filter(c => vis(c.r));
      const out = [];
      for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (inter(labels[i].r, labels[j].r) > 6) out.push(`name/name: ${labels[i].t} | ${labels[j].t}`);
      for (const l of labels) for (const c of cards) if (inter(l.r, c.r) > 6) out.push(`name/card: ${l.t} | ${c.t}`);
      return { n: labels.length, out };
    });
    total += r.out.length;
    if (r.out.length) rows.push(`${id} (${r.n} names): ${r.out.join('; ')}`);
  }
  console.log(`screens ${ids.length}, overlaps ${total} ${total ? 'FAIL' : 'PASS'}`);
  process.exitCode = total ? 1 : 0;
  for (const x of rows) console.log(x);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
