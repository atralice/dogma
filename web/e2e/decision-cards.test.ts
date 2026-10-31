import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: a decision card on the Decisions page of the local preview, rendered from this repo's .map/ (D-74-1 has a card).
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'decision-cards');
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
  await page.getByRole('button', { name: /Where the decision card goes/ }).first().click();
  const card = page.getByRole('list', { name: 'Options for D-74-1' }).first();
  const options = card.getByRole('listitem');
  assert.equal(await options.count(), 2);
  const first = await options.nth(0).innerText();
  for (const term of ['Gain', 'Risk', 'Example', 'Cost to reverse']) assert.ok(first.includes(term), term);
  assert.ok(!first.includes('Pick it when'), 'when left the card (D-65)');
  assert.match(first, /recommended by Claude/i);
  assert.doesNotMatch(await options.nth(1).innerText(), /recommended/i);
  await card.screenshot({ path: join(outDir, 'decision-card.png') });
});

test('Decisions: each decision id links to the page of the decision (#147)', async () => {
  await page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/decisions/`, { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'D-74-1', exact: true }).first().click();
  await page.waitForURL(/\/decisions\/[0-9a-f-]{36}\/?$/);
  await page.getByRole('heading', { name: /^D-74-1 Where the decision card goes/, level: 1 }).waitFor();
  // The page opens the decision with its card.
  assert.equal(await page.getByRole('list', { name: 'Options for D-74-1' }).count(), 1);
  await page.getByRole('link', { name: 'All decisions' }).click();
  await page.getByRole('heading', { name: 'Decisions', level: 1 }).waitFor();
});
