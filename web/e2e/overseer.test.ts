import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the stakeholder's overseer view in the local preview, rendered from this repo's .map/.
const outDir = process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e');
let preview: Awaited<ReturnType<typeof servePreview>>;
let browser: Browser;
let page: Page;

before(async () => {
  preview = await servePreview();
  browser = await chromium.launch();
  page = await (await browser.newContext({ viewport: { width: 1280, height: 1024 }, colorScheme: 'dark' })).newPage();
  mkdirSync(outDir, { recursive: true });
});

after(async () => {
  await browser?.close();
  preview?.server.close();
});

test('Overseer: needs you, decisions, every part and zone with who decides, always ask; no code or file paths', async () => {
  await page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/overseer/`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Overseer', level: 1 }).waitFor();
  await page.getByText('Needs you').first().waitFor();
  const core = page.locator('ul[aria-label="Zones"] > li').filter({ hasText: 'Core library' });
  assert.match(await core.innerText(), /critical[\s\S]*Antonio Tralice decides/i);
  assert.match(await page.locator('ul[aria-label="Parts of Mission Control"]').innerText(), /Sign In/);
  const ask = await page.locator('ul[aria-label="Always ask"]').innerText();
  assert.equal((ask.match(/default · cannot be removed/g) ?? []).length, 3);
  const text = await page.locator('main').innerText();
  // No zone paths and no entry files. (Decision text is what people wrote; on AppMap it names files.)
  assert.doesNotMatch(text, /packages\/core\/src|web\/src\/|cli\/src|\*\*/);
  await page.screenshot({ path: join(outDir, 'overseer.png'), fullPage: true });
});
