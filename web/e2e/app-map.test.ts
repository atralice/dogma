import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the app map on the Map tab (docs/design/APP_MAP.md), in the local preview, rendered from this repo's .map/.
// Run `npm run test:e2e --workspace=@appmap/web`. Step screenshots go to web/.e2e (E2E_OUTPUT to change it).
const outDir = process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e');
let preview: Awaited<ReturnType<typeof servePreview>>;
let browser: Browser;
let page: Page;

before(async () => {
  preview = await servePreview();
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  mkdirSync(outDir, { recursive: true });
});

after(async () => {
  await browser?.close();
  preview?.server.close();
});

const open = (path: string) => page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/${path}`, { waitUntil: 'networkidle' });
const shot = (name: string) => page.screenshot({ path: join(outDir, `${name}.png`) });
const node = (id: string) => page.locator(`[data-node="${id}"]`);
const lit = async (id: string) => (await node(id).getAttribute('data-lit')) === 'true';

test('Map: the lantern opens at the start door, and a click lights the place, its arcs and the places they reach', async () => {
  await open('map/');
  const signIn = page.getByRole('button', { name: /^Screen Sign in/ });
  await signIn.waitFor();
  assert.equal(await signIn.getAttribute('aria-pressed'), 'true', 'the map opens at its start, the sign-in door');
  assert.ok(await lit('github-oauth'), 'one hop from Sign in: the GitHub sign-in page');
  assert.ok(!(await lit('tickets')), 'the rest keeps its place, dark');
  assert.ok(await page.getByRole('button', { name: /^Sign in with GitHub: from Sign in/ }).first().isVisible(), 'a lit arc shows its name, in the look of its control');
  await shot('app-map-1-lantern');

  await page.getByRole('button', { name: /^Screen Repositories/ }).click();
  assert.ok(await lit('product'), 'Repositories leads to the Product page');
  assert.ok(!(await lit('sign-in')), 'Sign in is dark now');
  assert.match(page.url(), /[?&]node=repositories/, 'the address keeps the place');
  await shot('app-map-2-click');
});

test('Map: the view selector lists the lantern, the whole map and every flow; a flow is a line', async () => {
  await open('map/');
  await page.getByRole('button', { name: 'View', exact: true }).click();
  const items = await page.getByRole('menuitemradio').allInnerTexts();
  assert.deepEqual(items.map((t) => t.replace('✓', '').trim()), ['Lantern', 'Whole map', 'E2E review', 'Onboarding']);
  await page.getByRole('menuitemradio', { name: 'Onboarding' }).click();
  await page.locator('[data-view="flow:onboarding"]').waitFor();
  assert.equal(await node('product').count(), 1, 'a step of the flow');
  assert.equal(await node('tickets').count(), 0, 'a place that is not a step is not drawn');
  assert.ok((await page.locator('g[data-arc^="gap:"]').count()) > 0, 'a step with no way to the next shows the gap');
  await shot('app-map-3-flow');

  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('menuitemradio', { name: 'Whole map' }).click();
  assert.ok(await lit('tickets') && (await lit('sign-in')), 'the whole map is lit');
});

test('Map: the error layer hides the places that show a failure', async () => {
  await open('map/?node=repositories');
  assert.equal(await node('handoff-failed').count(), 1);
  await page.getByRole('button', { name: /^Layers/ }).click();
  await page.getByRole('switch', { name: 'Errors' }).click();
  assert.equal(await node('handoff-failed').count(), 0, 'with the error layer off, an error place is not drawn');
  assert.equal(await page.locator('g[data-tone="crit"]').count(), 0, 'nor an error arc');
});

test('Map: one role at a time; an arc to a place the role does not have is locked', async () => {
  await open('map/?node=product');
  await page.getByRole('button', { name: /^Layers/ }).click();
  await page.getByRole('switch', { name: 'Menu arcs' }).click();
  const overseer = page.getByRole('button', { name: /^Overseer: from Product/ });
  assert.equal(await overseer.getAttribute('data-locked'), null, 'developers have the Overseer page');
  await page.getByRole('radio', { name: 'Coding agents' }).click();
  assert.equal(await overseer.getAttribute('data-locked'), 'true', 'agents do not: the arc is locked');
  await page.keyboard.press('Escape');
  await shot('app-map-4-role');
});
