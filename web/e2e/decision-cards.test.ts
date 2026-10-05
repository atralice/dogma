import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: a decision card on the Decisions page of the local preview, rendered from this repo's .map/ (D-74-1 has a card).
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

test('Decisions: a proposal opens as a card, with the options side by side and the recommendation marked', async () => {
  await page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/decisions/`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Decisions', level: 1 }).waitFor();
  await page.getByRole('button', { name: /D-74-1/ }).first().click();
  const card = page.getByRole('list', { name: 'Options for D-74-1' }).first();
  const options = card.getByRole('listitem');
  assert.equal(await options.count(), 2);
  const first = await options.nth(0).innerText();
  for (const term of ['Gain', 'Cost', 'Pick it when', 'Example', 'Cost to reverse']) assert.ok(first.includes(term), term);
  assert.match(first, /recommended by Claude/i);
  assert.doesNotMatch(await options.nth(1).innerText(), /recommended/i);
  await card.screenshot({ path: join(outDir, 'decision-card.png') });
});
