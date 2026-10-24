// Use the map as a person does and fail if something moves that should not: a click on a place you can see does not
// move the camera, and opening a group (a stack or an action) or clicking a copy moves no other place on the screen.
// Usage: node scripts/map-stillness.cjs <map page URL>, with the preview served (npm run preview:map).
const { chromium } = require('playwright');
const page_ = process.argv[2] || 'http://localhost:5180/r/atralice/gb/map/';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const fails = [];
  let clicks = 0, opened = 0;
  const camera = () => p.evaluate(() => document.querySelector('.react-flow__viewport').style.transform);
  // Where each card on the screen is, by its label.
  const places = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-kind]:not([data-map-copy])')].map(e => {
    const r = e.getBoundingClientRect();
    return [e.querySelector('button')?.getAttribute('aria-label') ?? '', `${Math.round(r.x)},${Math.round(r.y)}`];
  }).filter(([, at]) => !at.startsWith('-'))));
  const moved = (a, c) => Object.keys(a).filter(k => c[k] !== undefined && a[k] !== c[k]);
  const onScreen = async (card) => {
    const box = await card.boundingBox();
    return !!box && box.x > 0 && box.y > 140 && box.x + box.width < 1440 && box.y + box.height < 900;
  };
  for (const start of ['login', 'athlete-profile', 'trainer-athlete', 'admin-home']) {
  await p.goto(`${page_}?node=${start}`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  // Each card by its node id, so a details icon that shows on a selected card is never taken for it.
  const ids = await p.evaluate(() => [...document.querySelectorAll('[data-kind="screen"][data-node]:not([data-map-copy])')].map(e => e.dataset.node));
  const visibleCards = [];
  for (const id of ids) {
    const card = p.locator(`[data-node="${id}"] button[aria-pressed]`).first();
    if (await onScreen(card)) visibleCards.push(card);
  }
  for (const card of visibleCards.slice(0, 8)) {
    const name = await card.getAttribute('aria-label');
    const [c0, p0] = [await camera(), await places()];
    await card.click(); await p.waitForTimeout(600); clicks++;
    const [c1, p1] = [await camera(), await places()];
    if (c0 !== c1) fails.push(`click moved the camera: ${name}`);
    const m = moved(p0, p1); if (m.length) fails.push(`click moved ${m.length} places`);
    // Double-click opens a stack in place: the other places stay. (A screen with no states opens its details.)
    if (!/states/.test(name)) continue;
    const frames = await p.locator('[data-frame="group"]').count();
    await card.dblclick(); await p.waitForTimeout(800);
    if (await p.locator('[data-frame="group"]').count() <= frames) fails.push(`double-click did not open ${name}`);
    const [c2, p2] = [await camera(), await places()];
    if (c1 !== c2) fails.push(`opening moved the camera: ${name}`);
    const m2 = moved(p1, p2).filter(k => k !== name);
    if (m2.length) fails.push(`opening ${name} moved: ${m2.slice(0, 4).join(' | ')}`);
    // Close it with its close button.
    const close = p.getByRole('button', { name: new RegExp(`^Close ${name.replace(/^Screen /, '').replace(/, .*$/, '')}`) }).first();
    if (await close.count()) await close.click(); else await card.dblclick();
    await p.waitForTimeout(500);
    opened++;
  }
  // A click on a copy: the place it stands for is selected, and the camera stays.
  let copy = null;
  for (const c of await p.locator('[data-map-copy] button[aria-pressed]').all()) if (await onScreen(c)) { copy = c; break; }
  if (copy) {
    const c0 = await camera();
    await copy.click(); await p.waitForTimeout(700);
    if (c0 !== await camera()) fails.push(`a click on a copy moved the camera (from ${start})`);
  }
  }
  // An action dot (or a copy of one) on the screen opens its box on the screen, and no place moves.
  let dots = 0;
  for (const start of ['trainer-athlete-week', 'athlete-day', 'admin-user']) {
    await p.goto(`${page_}?node=${start}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(800);
    const labels = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /^(Action|Copy of action) /.test(b.getAttribute('aria-label') || '')).filter(b => { const r = b.getBoundingClientRect(); return r.x > 20 && r.y > 150 && r.right < innerWidth - 20 && r.bottom < innerHeight - 20; }).map(b => b.getAttribute('aria-label')).slice(0, 3));
    for (const label of labels) {
      await p.goto(`${page_}?node=${start}`, { waitUntil: 'networkidle' });
      await p.waitForTimeout(800);
      const [c0, p0] = [await camera(), await places()];
      await p.getByRole('button', { name: label, exact: true }).first().dblclick();
      await p.waitForTimeout(800);
      const box = await p.evaluate(() => { const f = [...document.querySelectorAll('[data-frame="group"]')].pop(); if (!f) return null; const r = f.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom }; });
      if (!box) fails.push(`double-click did not open ${label}`);
      else if (box.right < 0 || box.x > 1440 || box.bottom < 0 || box.y > 900) fails.push(`${label} opened off the screen`);
      if (c0 !== await camera()) fails.push(`opening ${label} moved the camera`);
      const m = moved(p0, await places()); if (m.length) fails.push(`opening ${label} moved ${m.length} places`);
      dots++;
    }
  }
  console.log(`opened ${dots} action dots`);
  console.log(`clicked ${clicks} cards, opened ${opened} stacks; ${fails.length ? 'FAIL' : 'PASS'}`);
  for (const f of fails) console.log(' ', f);
  process.exitCode = fails.length ? 1 : 0;
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
