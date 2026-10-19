import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: who decides each part, on the Control page of the local preview, rendered from this repo's .map/ (#172).
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'control');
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

const open = (query = '') => page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/control/${query}`, { waitUntil: 'networkidle' });
/** The parts of a surface, and the modules, are folded: the summary counts them, and a click opens the list. */
const unfold = (section: string) => page.locator(`section[aria-label="${section}"] summary`).click();

test('Control: every part and module with who decides; no code or file paths; no buttons for the developer', async () => {
  await open();
  assert.match(await page.locator('section[aria-label="Modules"] summary').innerText(), /\d+ modules · 1 critical$/, 'folded, with a count');
  await unfold('Modules');
  await unfold('Mission Control');
  const core = page.locator('ul[aria-label="Modules"] > li').filter({ hasText: 'Core library' });
  assert.match(await core.innerText(), /critical[\s\S]*Antonio Tralice decides/i);
  assert.match(await page.locator('ul[aria-label="Parts of Mission Control"]').innerText(), /Sign In/);
  assert.equal(await page.getByRole('button', { name: /^Take back:/ }).count(), 0, 'only the stakeholder takes back');
  const text = await page.locator('ul[aria-label="Modules"]').innerText();
  assert.doesNotMatch(text, /packages\/core\/src|web\/src\/|cli\/src|\*\*/, 'module titles, never their paths');
});

test('Control: the stakeholder takes a module back, marks a part critical and adds an always-ask item, then sends them', async () => {
  await open('?as=stakeholder');
  await unfold('Modules');
  await unfold('Mission Control');
  await page.getByRole('button', { name: 'Take back: Documentation' }).click();
  await page.getByRole('button', { name: 'Mark critical: Theme Toggle' }).click();
  await page.getByRole('textbox', { name: 'New always-ask item' }).fill('The change sends an email to a client.');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const queued = await page.locator('ul[aria-label="Your changes to send"]').innerText();
  assert.match(queued, /Take back Documentation/);
  assert.match(queued, /Mark Theme Toggle critical, the developer decides/);
  assert.match(queued, /Always ask: "The change sends an email to a client\."/);
  // The queue is a draft in this browser: it survives a reload.
  await page.reload({ waitUntil: 'networkidle' });
  assert.match(await page.locator('ul[aria-label="Your changes to send"]').innerText(), /Take back Documentation/);
  await page.screenshot({ path: join(outDir, 'control-changes.png'), fullPage: false });
  await page.getByRole('button', { name: 'Send to the developer' }).click();
  await page.getByText('The local preview cannot send changes.').waitFor();
});

test('Control: an invited person sees who decides and always ask, but no setup or imported names (D-172-1)', async () => {
  await open('?as=invited');
  await page.locator('section[aria-label="Modules"]').waitFor();
  const text = await page.locator('main').innerText();
  assert.doesNotMatch(text, /^(Setup|Names from GitHub Actions)$/m, 'the developer\'s panels are not there');
  assert.deepEqual(await page.getByRole('navigation', { name: 'Repo' }).getByRole('link').allInnerTexts(), ['Map', 'Decisions', 'Control']);
});

test('Feature page: an invited person sees no files, modules or prompts for an agent (D-172-1)', async () => {
  await page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/f/sign-in/?as=invited`, { waitUntil: 'networkidle' });
  const text = await page.locator('main').innerText();
  assert.match(text, /Sign In/);
  assert.doesNotMatch(text, /web\/src\/|Entry|Hand to an agent/);
});
