import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: flows (#42, #148) in the local preview, rendered from this repo's .map/: the home page lists flows first, a flow
// page has its steps in order, and a feature links back to its flows.
// Run `npm run test:e2e --workspace=@appmap/web`. Step screenshots go to web/.e2e/<this test file> (E2E_OUTPUT to change web/.e2e).
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'flows');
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

test('A flow page has its steps in order', async () => {
  await open('fl/onboarding/');
  const steps = page.getByRole('table', { name: 'Onboarding steps' });
  const rows = await steps.getByRole('row').allInnerTexts();
  assert.deepEqual(rows.slice(1).map((r) => r.split('\t')[1]), ['Onboarding Skill', 'Map Validate', 'Agents Block', 'Control Hook', 'Sign In', 'Map Page']);
  assert.match(rows[4], /4 \(optional\)/);
  const details = await page.locator('main').innerText();
  assert.match(details, /Coding Agent/);
  assert.match(details, /Mission Control/, 'the flow crosses surfaces');
  assert.match(details, /of 6 features are critical\./);
  await shot('flows-2-flow-page');
});

test('A feature links to its flows; surfaces, modules and roles are plain text (no code views for people, D-46)', async () => {
  await open('fl/onboarding/');
  await page.getByRole('table', { name: 'Onboarding steps' }).getByRole('link', { name: 'Map Validate' }).click();
  await page.waitForURL(/\/f\/map-validate\/?$/);
  const main = page.locator('main');
  assert.match(await main.innerText(), /Onboarding \(step 2 of 6\)/);
  assert.equal(await main.getByRole('link', { name: 'Developers' }).count(), 0, 'a role has no page');
  assert.equal(await main.getByRole('link', { name: 'Map CLI' }).count(), 0, 'a surface has no page');
  await shot('flows-3-feature');
});

test('Feature page: related decisions by level, each with who answered it', async () => {
  await open('f/map-page/');
  const feature = page.getByRole('region', { name: 'Decisions: This feature' });
  const whole = page.getByRole('region', { name: 'Decisions: Whole app' });
  assert.match(await feature.innerText(), /D-164-1/);
  assert.match(await whole.innerText(), /D-2\nWhere the map lives/);
  assert.match(await whole.innerText(), /Antonio Tralice on 2026-09-21/);
  assert.equal(await page.getByRole('region', { name: 'Decisions: Its code modules' }).count(), 1, 'the core module has decisions too, or the section is hidden');
  // No code views for people (D-177-1) and no feature actions (D-177-2). Decision text can name them, so check the page's own parts.
  assert.equal(await page.getByText('Entry', { exact: true }).count(), 0, 'no Entry row');
  assert.equal(await page.getByRole('heading', { name: 'Modules' }).count() + (await page.getByText('Modules', { exact: true }).count()), 0, 'no Modules panel');
  assert.equal(await page.getByRole('group', { name: 'Feature actions' }).count(), 0, 'no feature actions');
  await shot('flows-4-feature-decisions');
});
