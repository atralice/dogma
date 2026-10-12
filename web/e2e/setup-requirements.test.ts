import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the Setup panel of the Control page in the local preview, rendered from this repo's .map/requirements.yaml.
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'setup-requirements');
let preview: Awaited<ReturnType<typeof servePreview>>;
let browser: Browser;
let context: BrowserContext;
let page: Page;

before(async () => {
  preview = await servePreview();
  browser = await chromium.launch();
  context = await browser.newContext({ viewport: { width: 1280, height: 1024 }, colorScheme: 'dark', permissions: ['clipboard-read', 'clipboard-write'] });
  page = await context.newPage();
  mkdirSync(outDir, { recursive: true });
});

after(async () => {
  await browser?.close();
  preview?.server.close();
});

const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

test('Control: Setup lists requirements by type, required first, with Check, Set up and Check all prompts, and no status', async () => {
  await page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/control/`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Control', level: 1 }).waitFor();
  const env = page.getByRole('region', { name: 'Environment variables' });
  const items = await env.locator('[data-requirement]').allInnerTexts();
  assert.ok(items.length > 3);
  // Required first: no required item after an optional one.
  const required = items.map((t) => /required/.test(t) && !/optional/.test(t));
  assert.equal(required.indexOf(false) === -1 || required.lastIndexOf(true) < required.indexOf(false), true);
  for (const kind of ['Command-line tools', 'Other dependencies and services']) await page.getByRole('region', { name: kind }).waitFor();
  // No present or missing status: AppMap cannot see the machine.
  for (const item of await page.locator('[data-requirement]').allInnerTexts()) assert.doesNotMatch(item, /\b(present|missing|not set)\b/i);

  // Each button opens its prompt in the editable box; Copy prompt copies it (spec 5k2).
  const copy = async (button: string) => {
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.getByRole('region', { name: button, exact: true }).getByRole('button', { name: 'Copy prompt' }).click();
    return clipboard();
  };
  assert.equal(
    await copy('Check GITHUB_APP_PRIVATE_KEY'),
    'Check if `GITHUB_APP_PRIVATE_KEY` is set up on this machine. Use `test -n "$GITHUB_APP_PRIVATE_KEY"`. If it is not set in the shell, look for GITHUB_APP_PRIVATE_KEY in .env.local, and report only present or missing. Report present, missing, or wrong version. Never print a secret value.'
  );
  assert.ok((await copy('Set up node')).startsWith('Set up `node` on this machine. Follow `Install Node 22 from nodejs.org'));
  const all = await copy('Check all');
  assert.ok(all.includes('Never print a secret value') && all.includes('GITHUB_CLIENT_SECRET') && all.includes('Use `node --version`. It needs version 22.x.'));
  await page.locator('section[aria-label="Environment variables"]').locator('xpath=..').locator('xpath=..').screenshot({ path: join(outDir, 'control-setup.png') });
});
