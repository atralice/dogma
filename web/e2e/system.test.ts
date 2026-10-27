import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the System page (D-68), in the local preview, rendered from this repo's .map/: the apps, the modules they use,
// and the data sources and services. Step screenshots go to web/.e2e/system.
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'system');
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

const shot = (name: string) => page.screenshot({ path: join(outDir, `${name}.png`) });

test('System: the tab shows the apps, their modules and what they use; a click lists what a box reaches, with no file path (D-68, D-69)', async () => {
  await page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/`, { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'System' }).click();
  await page.locator('[data-system-node]').first().waitFor();
  assert.ok((await page.locator('[data-system-node^="app:"]').count()) >= 1, 'the apps are there');
  assert.ok((await page.locator('[data-system-node^="module:"]').count()) >= 5, 'and the modules');
  const github = page.locator('[data-system-node="source:github-api"]');
  assert.ok(await github.isVisible(), 'and the services: the GitHub API');
  await shot('system-1-page');

  // A service: what calls it.
  await github.click();
  const panel = page.getByRole('complementary', { name: 'GitHub API' });
  await panel.waitFor();
  assert.ok((await panel.getByRole('button').filter({ hasText: /./ }).count()) > 1, 'its panel lists the modules that call it');
  await shot('system-2-service');

  // A module that reads the database: it reaches the database.
  await page.locator('[data-system-node="module:web-auth"]').click();
  const auth = page.getByRole('complementary').last();
  assert.match((await auth.textContent()) ?? '', /reads/i, 'a module says what it reads');
  assert.ok(!/\b(src|web|packages)\/[\w-]+\//.test((await page.locator('main').textContent()) ?? ''), 'no file path shows on the page');
});
