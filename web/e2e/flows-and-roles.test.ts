import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: flows and roles (#42) in the local preview, rendered from this repo's .map/: the Flows view of the Map,
// a flow page with its steps in order, its E2E tests tab, and the links from a feature to its flows and roles and back.
// Run `npm run test:e2e --workspace=@appmap/web`. Step screenshots go to web/.e2e/<this test file> (E2E_OUTPUT to change web/.e2e).
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'flows-and-roles');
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

test('Implementation: the view switch has surfaces, flows, roles and apps; the flows view groups features in step order', async () => {
  await open('implementation/');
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

test('A flow has an E2E tests tab: the flow test checks each step; the dashboard lists coverage by flow (D-25)', async () => {
  await open('fl/e2e-review/');
  await page.getByRole('navigation', { name: 'Flow' }).getByRole('link', { name: 'E2E tests' }).click();
  await page.waitForURL(/\/fl\/e2e-review\/e2e\/?$/);
  const main = page.locator('main');
  assert.match(await main.innerText(), /3 of 3 features have e2e tests/);
  const files = await page.getByRole('list', { name: 'Test files' }).innerText();
  assert.ok(files.includes('web/e2e/map-and-control.test.ts'));
  assert.match(files, /Listed by flow E2E review/);
  const steps = await page.getByRole('table', { name: 'E2E tests by feature in this flow' }).innerText();
  assert.ok(steps.indexOf('Map Page') < steps.indexOf('Control Page') && steps.indexOf('Control Page') < steps.indexOf('E2E Dashboard'), 'steps in order');
  await shot('flows-5-flow-e2e');

  await open('control/e2e/');
  const byFlow = await page.getByRole('table', { name: 'E2E coverage by flow' }).innerText();
  assert.match(byFlow, /E2E review[\s\S]*3 of 3[\s\S]*web\/e2e\/map-and-control\.test\.ts/);
  await page.getByRole('table', { name: 'E2E coverage by flow' }).getByRole('link', { name: 'E2E review' }).click();
  await page.waitForURL(/\/fl\/e2e-review\/e2e\/?$/);
});
