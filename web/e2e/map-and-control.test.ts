import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the Implementation page (the lanes), the Control page, its E2E tests tab, and the E2E tests tab of features, surfaces and modules, in the local preview, rendered from this repo's .map/.
// Run `npm run test:e2e --workspace=@appmap/web`. Step screenshots go to web/.e2e/<this test file> (E2E_OUTPUT to change web/.e2e).
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'map-and-control');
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

test('Implementation: the lanes show e2e coverage in the summary, and a feature shows its e2e test files', async () => {
  // With an app map, the Map tab shows it, and the lanes of features and modules are on the Implementation page.
  await open('implementation/');
  await page.getByRole('heading', { name: 'Implementation', level: 1 }).waitFor();
  const summary = page.locator('aside');
  assert.match(await summary.innerText(), /E2E TESTS|E2E tests/i);
  assert.match(await summary.innerText(), /\d+ of \d+ features have e2e tests\./);
  await shot('map-1-summary');

  await page.getByRole('button', { name: /^Feature Map Browser/ }).click();
  const panel = await summary.innerText();
  assert.ok(panel.includes('web/e2e/map-and-control.test.ts'), 'the Map Browser feature, the lanes on Implementation, lists this test file');
  await shot('map-2-feature');
});

test('Control: the overview links to the E2E tests tab, which lists critical parts with no e2e tests', async () => {
  await open('control/');
  const tabs = page.getByRole('navigation', { name: 'Control' });
  await tabs.waitFor();
  // The E2E tests tab is under Control, not in the repo nav.
  const nav = await page.getByRole('navigation', { name: 'Repo' }).getByRole('link').allInnerTexts();
  assert.deepEqual(nav, ['Product', 'Map', 'Implementation', 'Decisions', 'Tickets', 'Control', 'Measure', 'Overseer'], 'the repo nav has no E2E tests tab');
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
  assert.equal(await page.getByRole('table', { name: 'E2E coverage by module' }).getByRole('row').count() > 1, true);
  await shot('control-2-e2e');
});

test('Add e2e tests: a critical gap hands a prompt to an agent, and each feature has an E2E tests tab', async () => {
  await open('control/e2e/');
  const gaps = page.getByRole('list', { name: 'Critical, with no e2e tests' });
  const signIn = gaps.getByRole('listitem').filter({ hasText: 'Sign In' }).filter({ hasNotText: 'Preview' });
  await signIn.getByRole('button', { name: 'Add e2e tests' }).click();
  await signIn.getByRole('button', { name: 'Copy prompt' }).waitFor();
  assert.match(await signIn.getByLabel('Prompt', { exact: true }).inputValue(), /^Add e2e tests for feature:sign-in \(Sign In\)/);
  await shot('e2e-1-gap-prompt');

  await signIn.getByRole('link', { name: 'Sign In' }).click();
  await page.waitForURL(/\/f\/sign-in\/e2e\/?$/);
  const tabs = page.getByRole('navigation', { name: 'Feature' });
  assert.equal(await tabs.getByRole('link', { name: /E2E tests/ }).getAttribute('aria-current'), 'page');
  const main = await page.locator('main').innerText();
  assert.ok(main.includes('Critical, with no e2e tests'));
  assert.ok(main.includes('Add e2e tests'));
  await shot('e2e-2-feature-gap');

  await open('f/map-browser/e2e/');
  const files = await page.getByRole('list', { name: 'Test files' }).innerText();
  assert.ok(files.includes('web/e2e/map-and-control.test.ts'));
  assert.match(files, /Also checks .*Control Page/);
  assert.ok((await page.locator('main').innerText()).includes('Add more e2e tests'));
  await shot('e2e-3-feature-covered');
});


test('Surfaces and modules have the same E2E tests tab, with their features and the call to action', async () => {
  await open('control/e2e/');
  await page.getByRole('table', { name: 'E2E coverage by module' }).getByRole('link', { name: 'Core library' }).click();
  await page.waitForURL(/\/m\/core\/e2e\/?$/);
  assert.equal(await page.getByRole('navigation', { name: 'Module' }).getByRole('link', { name: /E2E tests/ }).getAttribute('aria-current'), 'page');
  const features = await page.getByRole('table', { name: 'E2E tests by feature in this module' }).innerText();
  assert.ok(features.includes('Map Page') && features.includes('Map Pack'), 'the module lists its features, with and without tests');
  assert.match(await page.getByRole('list', { name: 'Test files' }).innerText(), /Checks .*Map Page/);
  await shot('e2e-4-module');

  await open('s/cli/e2e/');
  assert.equal(await page.getByRole('navigation', { name: 'Surface' }).getByRole('link', { name: /E2E tests/ }).getAttribute('aria-current'), 'page');
  const prompt = await page.getByLabel('Prompt', { exact: true }).inputValue();
  assert.ok(prompt.startsWith('Add e2e tests for surface:cli (Map CLI)'));
  assert.ok(prompt.includes('- Map Pack (feature:map-pack)'), 'the prompt names the features with no e2e tests');
  await shot('e2e-5-surface');
});
