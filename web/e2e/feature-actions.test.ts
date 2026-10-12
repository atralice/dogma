import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';
import { CLI_PROMPT_LIMIT } from '../src/lib/map-edits';

// E2E: the feature page's related decisions and next steps (#38), in the local preview of this repo's .map/.
// Run `npm run test:e2e --workspace=@appmap/web`. Step screenshots go to web/.e2e/<this test file> (E2E_OUTPUT to change web/.e2e).
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'feature-actions');
let preview: Awaited<ReturnType<typeof servePreview>>;
let browser: Browser;
let page: Page;

before(async () => {
  preview = await servePreview();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 1024 }, colorScheme: 'dark' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  page = await context.newPage();
  mkdirSync(outDir, { recursive: true });
});

after(async () => {
  await browser?.close();
  preview?.server.close();
});

const open = (path: string) => page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/${path}`, { waitUntil: 'networkidle' });
const shot = (name: string) => page.screenshot({ path: join(outDir, `${name}.png`), fullPage: true });
// Each prompt shows in an editable box before it is handed off (spec 5k2); a change request still opens on demand.
const showText = () => page.getByLabel('Prompt', { exact: true }).inputValue();
const request = () => page.locator('details').filter({ hasText: 'Show the request' });

test('Feature page: related decisions by level, each with who answered it', async () => {
  await open('f/map-page/');
  const feature = page.getByRole('region', { name: 'Decisions: This feature' });
  const whole = page.getByRole('region', { name: 'Decisions: Whole app' });
  assert.match(await feature.innerText(), /D-164-1/);
  assert.match(await whole.innerText(), /D-2\nWhere the map lives/);
  assert.match(await whole.innerText(), /Antonio Tralice on 2026-09-21/);
  assert.equal(await page.getByRole('region', { name: 'Decisions: Its code modules' }).count(), 1, 'the core module has decisions too, or the section is hidden');
  await shot('actions-1-decisions');
});

test('Ask about this feature: a prompt in the language of the question, for the person’s own agent', async () => {
  await open('f/map-page/');
  const actions = page.getByRole('group', { name: 'Feature actions' });
  assert.equal(await actions.getByRole('button', { name: 'Ask about this feature' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('button', { name: 'Copy prompt', exact: true }).isDisabled(), true, 'no question yet');
  await page.getByLabel('Your question').fill('¿Por qué el mapa tiene vistas por rol?');
  assert.equal(await page.getByRole('button', { name: 'Copy prompt', exact: true }).isDisabled(), false);
  let text = await showText();
  // A prompt longer than the Claude Code link takes has no link: Copy prompt and Hand to an agent still work.
  const cli = page.getByRole('link', { name: 'Open in Claude Code' });
  if (text.length <= CLI_PROMPT_LIMIT) assert.ok((await cli.getAttribute('href'))?.startsWith('claude-cli://open?repo=atralice%2Fappmap&q='));
  else assert.equal(await cli.count(), 0, 'no link for a prompt that is too long');
  assert.match(text, /Question: ¿Por qué el mapa tiene vistas por rol\?/);
  assert.match(text, /Answer in the language of the question/);

  // The language is a setting of this browser: it wins over the question, and a reload keeps it.
  await page.getByLabel('Answer in').selectOption('es');
  assert.match(await showText(), /Answer in Spanish/);
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.getByLabel('Answer in').inputValue(), 'es');
  await page.getByLabel('Your question').fill('Why?');
  text = await showText();
  assert.match(text, /Answer in Spanish/);
  assert.match(text, /D-164-1 /);
  await shot('actions-2-ask');
});

test('Suggest a change: a GitHub issue with the context; a decision it goes against is answered now or postponed', async () => {
  await open('f/map-page/');
  await page.getByRole('button', { name: 'Suggest a change' }).click();
  await page.getByLabel('The change, in plain words').fill('Bring back the lanes.');
  // A request longer than a GitHub link takes says so, and Copy request still works.
  const issue = page.getByRole('link', { name: 'Open as a GitHub issue' });
  if (await issue.count()) assert.ok((await issue.getAttribute('href'))?.startsWith('https://github.com/atralice/appmap/issues/new?title=Map%20Page%3A%20Bring%20back%20the%20lanes.'));
  else await page.getByText('The request is too long for a link. Copy it into the tracker.').waitFor();
  assert.equal(await page.getByRole('alert').count(), 0);
  await page.getByLabel(/^D-164-1 /).check();
  assert.match(await page.getByRole('alert').innerText(), /contradicts a recorded decision/);
  // Each marked decision: answer now or postpone (D-34). Postpone is the default; the open question goes in the issue.
  const step = page.getByRole('radiogroup', { name: 'What to do about D-164-1' });
  assert.equal(await step.getByRole('radio', { name: /Postpone/ }).getAttribute('aria-checked'), 'true');
  await request().locator('summary').click();
  let text = await request().locator('pre').innerText();
  assert.match(text, /This change goes against D-164-1/);
  assert.match(text, /\*\*D-164-1 .*:\*\* postponed\. The open question waits for /);
  assert.match(text, /\nsupersedes: [0-9a-f-]{36}\n```/);
  await step.getByRole('radio', { name: /Answer now/ }).click();
  const answer = page.getByRole('radiogroup', { name: 'New answer to D-164-1' });
  assert.ok((await answer.getByRole('radio').count()) >= 1, 'the other answers to D-164-1');
  await page.getByLabel('Why (D-164-1)').fill('People miss the lanes.');
  text = await request().locator('pre').innerText();
  assert.doesNotMatch(text, /D-164-1 .*postponed/);
  assert.match(text, /why: "People miss the lanes\."|suggests /, 'an answer by the decider, or a suggestion that waits for them');
  await shot('actions-3-suggest');
});

test('Hand to an agent: a ready prompt with the files, critical modules and rules', async () => {
  await open('f/map-page/');
  await page.getByRole('button', { name: 'Hand to an agent' }).click();
  await page.getByLabel('Task (optional)').fill('Add a modules view.');
  const text = await showText();
  assert.match(text, /^Work on feature:map-page \(Map Page\) in atralice\/appmap\.\n\nTask: Add a modules view\./);
  assert.match(text, /Code entry: .*web\/src\/lib\/app-map\.ts/);
  assert.match(text, /Critical marks: Core library/);
  assert.match(text, /Rules \(answered decisions\)/);
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), text);
  // Refine before handoff: Copy sends the edited text; a new prompt starts from the template again.
  await page.getByLabel('Prompt', { exact: true }).fill(`${text}\nAlso keep the old view.`);
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).click();
  assert.ok((await page.evaluate(() => navigator.clipboard.readText())).endsWith('Also keep the old view.'));
  await page.getByLabel('Task (optional)').fill('Add a roles view.');
  assert.doesNotMatch(await showText(), /Also keep the old view/);
  await shot('actions-4-agent');
});
