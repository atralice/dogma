import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the Map page, the Control page and its E2E tests tab, in the local preview, rendered from this repo's .map/.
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

test('Map page: the summary shows e2e coverage, and a feature shows its e2e test files', async () => {
  await open('map/');
  await page.getByRole('heading', { name: 'Map', level: 1 }).waitFor();
  const summary = page.locator('aside');
  assert.match(await summary.innerText(), /E2E TESTS|E2E tests/i);
  assert.match(await summary.innerText(), /\d+ of \d+ features list e2e tests\./);
  await shot('map-1-summary');

  await page.getByRole('button', { name: /^Feature Map Page/ }).click();
  const panel = await summary.innerText();
  assert.ok(panel.includes('web/e2e/map-and-control.test.ts'), 'the Map Page feature lists this test file');
  await shot('map-2-feature');
});

test('Control: the overview links to the E2E tests tab, which lists critical parts with no e2e tests', async () => {
  await open('control/');
  const tabs = page.getByRole('navigation', { name: 'Control' });
  await tabs.waitFor();
  assert.equal(await page.getByRole('navigation', { name: 'Repo' }).getByRole('link').count(), 6, 'the repo nav does not grow');
  assert.match(await page.locator('main').innerText(), /critical areas? (has|have) no e2e tests: .*Sign In/);
  await shot('control-1-overview');

  await tabs.getByRole('link', { name: /E2E tests/ }).click();
  await page.waitForURL(/\/control\/e2e\/?$/);
  const gaps = page.getByRole('list', { name: 'Critical, with no e2e tests' });
  await gaps.waitFor();
  assert.ok((await gaps.innerText()).includes('Sign In'), 'Sign In is critical and has no e2e tests yet');
  const files = await page.getByRole('list', { name: 'Test files' }).innerText();
  assert.ok(files.includes('web/e2e/map-and-control.test.ts'), 'this test file is listed with the features it checks');
  assert.ok(files.includes('E2E Dashboard'));
  assert.equal(await page.getByRole('table', { name: 'E2E coverage by zone' }).getByRole('row').count() > 1, true);
  await shot('control-2-e2e');
});
