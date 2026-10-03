import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the Map and Control pages of the local preview, rendered from this repo's .map/.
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

test('Control page: the E2E tests panel lists critical parts with no e2e tests', async () => {
  await open('control/');
  const gaps = page.getByRole('list', { name: 'Critical, with no e2e tests' });
  await gaps.waitFor();
  assert.ok((await gaps.innerText()).includes('Sign In'), 'Sign In is critical and has no e2e tests yet');
  await shot('control-1-e2e');
});
