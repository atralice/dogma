import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the stakeholder's overseer view in the local preview, rendered from this repo's .map/.
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'overseer');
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

test('Overseer: needs you, decisions, every part and module with who decides, always ask; no code or file paths', async () => {
  await page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/overseer/`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Overseer', level: 1 }).waitFor();
  await page.getByText('Needs you').first().waitFor();
  const core = page.locator('ul[aria-label="Modules"] > li').filter({ hasText: 'Core library' });
  assert.match(await core.innerText(), /critical[\s\S]*Antonio Tralice decides/i);
  assert.match(await page.locator('ul[aria-label="Parts of Mission Control"]').innerText(), /Sign In/);
  const ask = await page.locator('ul[aria-label="Always ask"]').innerText();
  assert.equal((ask.match(/default · cannot be removed/g) ?? []).length, 3);
  const text = await page.locator('main').innerText();
  // No module paths and no entry files. (Decision text is what people wrote; on AppMap it names files.)
  assert.doesNotMatch(text, /packages\/core\/src|web\/src\/|cli\/src|\*\*/);
  await page.screenshot({ path: join(outDir, 'overseer.png'), fullPage: true });
});

test('Overseer: the stakeholder takes a module back, marks a part critical and adds an always-ask item, then sends them', async () => {
  await page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/overseer/`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Take back: Documentation' }).click();
  await page.getByRole('button', { name: 'Mark critical: Theme Toggle' }).click();
  await page.getByRole('textbox', { name: 'New always-ask item' }).fill('The change sends an email to a client.');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const queued = await page.locator('ul[aria-label="Your changes to send"]').innerText();
  assert.match(queued, /Take back Documentation/);
  assert.match(queued, /Mark Theme Toggle critical, the developer decides/);
  assert.match(queued, /Always ask: "The change sends an email to a client\."/);
  // The defaults have no remove button: nobody can remove them.
  assert.equal(await page.locator('ul[aria-label="Always ask"] button').count(), 0);
  await page.screenshot({ path: join(outDir, 'overseer-changes.png'), fullPage: false });
  await page.getByRole('button', { name: 'Send to the developer' }).click();
  await page.getByText('The local preview cannot send changes.').waitFor();
});
