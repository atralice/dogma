import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: flows and roles (#42) in the local preview, rendered from this repo's .map/: the Flows view of the Map,
// a flow page with its steps in order, and the links from a feature to its flows and roles and back.
// Run `npm run test:e2e --workspace=@appmap/web`. Step screenshots go to web/.e2e (E2E_OUTPUT to change it).
const outDir = process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e');
let preview: Awaited<ReturnType<typeof servePreview>>;
let browser: Browser;
let page: Page;

before(async () => {
  preview = await servePreview();
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1280, height: 1024 }, colorScheme: 'dark' });
  mkdirSync(outDir, { recursive: true });
});

after(async () => {
  await browser?.close();
  preview?.server.close();
});

const open = (path: string) => page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/${path}`, { waitUntil: 'networkidle' });
const shot = (name: string) => page.screenshot({ path: join(outDir, `${name}.png`), fullPage: true });

test('Map: the view switch has surfaces, flows, roles and apps; the flows view groups features in step order', async () => {
  await open('map/');
  const views = page.getByRole('group', { name: 'Map view' });
  assert.deepEqual(await views.getByRole('button').allInnerTexts(), ['surfaces', 'flows', 'roles', 'apps']);
  assert.equal(await page.getByRole('button', { name: /^Surface Onboarding/ }).count(), 0, 'onboarding is not a surface');

  await views.getByRole('button', { name: 'flows' }).click();
  await page.getByRole('button', { name: /^Flow Onboarding/ }).click();
  const panel = page.locator('aside');
  assert.match(await panel.innerText(), /6 features\./);
  await shot('flows-1-map-view');

  await panel.getByRole('link', { name: 'Open flow page →' }).click();
  await page.waitForURL(/\/fl\/onboarding\/?$/);
  const steps = page.getByRole('table', { name: 'Onboarding steps' });
  const rows = await steps.getByRole('row').allInnerTexts();
  assert.deepEqual(rows.slice(1).map((r) => r.split('\t')[1]), ['Onboarding Skill', 'Map Validate', 'Agents Block', 'Control Hook', 'Sign In', 'Repo Glance']);
  assert.match(rows[4], /4 \(optional\)/);
  const details = await page.locator('main').innerText();
  assert.match(details, /Coding Agent/);
  assert.match(details, /Mission Control/, 'the flow crosses surfaces');
  assert.match(details, /of 6 features are critical\./);
  await shot('flows-2-flow-page');
});

test('A feature links to its flows and roles, and a role page lists its features', async () => {
  await open('fl/onboarding/');
  await page.getByRole('table', { name: 'Onboarding steps' }).getByRole('link', { name: 'Map Validate' }).click();
  await page.waitForURL(/\/f\/map-validate\/?$/);
  const main = page.locator('main');
  assert.match(await main.innerText(), /Onboarding \(step 2 of 6\)/);
  await shot('flows-3-feature');

  await main.getByRole('link', { name: 'Developers' }).click();
  await page.waitForURL(/\/ro\/developer\/?$/);
  const features = await page.getByRole('table', { name: 'Features Developers use' }).innerText();
  assert.ok(features.includes('Map Validate') && features.includes('Map Page'));
  assert.match(await page.locator('main').innerText(), /Onboarding/);
  await shot('flows-4-role');
});
