import { after, before, test } from 'node:test';
import assert from 'node:assert';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { servePreview } from '../scripts/preview/serve';

// E2E: the app map on the Map tab (docs/design/APP_MAP.md), in the local preview, rendered from this repo's .map/.
// Run `npm run test:e2e --workspace=@appmap/web`. Step screenshots go to web/.e2e/<this test file> (E2E_OUTPUT to change web/.e2e).
// One folder for each test file, so a screenshot links to the features of its file (#49).
const outDir = join(process.env.E2E_OUTPUT || join(resolve(__dirname, '..'), '.e2e'), 'app-map');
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

const open = (path: string) => page.goto(`${preview.base}/r/${preview.owner}/${preview.repo}/${path}`, { waitUntil: 'networkidle' });
const shot = (name: string) => page.screenshot({ path: join(outDir, `${name}.png`) });
const node = (id: string) => page.locator(`[data-node="${id}"]`);
const lit = async (id: string) => (await node(id).getAttribute('data-lit')) === 'true';
/** One zoom step in, and the map at rest. */
const zoomIn = async () => {
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(400);
};
/** One zoom step out, and the map at rest: what a person does to reach a place past the edge of the window. */
const zoomOut = async () => {
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.waitForTimeout(400);
};

test('Map: the lantern opens at the start door, and a click lights the place, its arcs in and out, and the places at their ends', async () => {
  await open('');
  const signIn = page.getByRole('button', { name: /^Screen Sign in/ });
  await signIn.waitFor();
  assert.equal(await signIn.getAttribute('aria-pressed'), 'true', 'the map opens at its start, the sign-in door');
  assert.ok(await lit('github-oauth'), 'one hop from Sign in: the GitHub sign-in page');
  assert.ok(!(await lit('tickets')), 'the rest keeps its place, dark');
  assert.ok((await page.locator('g[data-arc][data-lit="false"]').count()) > 0, 'the other arcs keep their place, dark: a click changes only what is lit');
  // Inside a screen, each way shows its name.
  await zoomIn();
  assert.ok(await page.getByRole('button', { name: /^Sign in with GitHub: from Sign in/ }).first().isVisible(), 'a lit arc shows its name, in the look of its control');
  await shot('app-map-1-lantern');
  await zoomOut();

  // A selection moves nothing, so Repositories can be past the edge of the window: a person zooms out to reach it.
  await zoomOut();
  await page.getByRole('button', { name: /^Screen Repositories/ }).click();
  await page.waitForTimeout(350);
  assert.ok(await lit('map'), 'Repositories leads to the Map, the home');
  assert.ok(await lit('github-oauth'), 'and GitHub sign-in leads to it: the ways in are lit too');
  assert.ok(!(await lit('tickets')), 'the rest is dark');
  assert.match(page.url(), /[?&]node=repositories/, 'the address keeps the place');
  await shot('app-map-2-click');
});

test('Map: the view selector lists the lantern, the whole map and every flow; a flow is a line', async () => {
  await open('');
  await page.getByRole('button', { name: 'View', exact: true }).click();
  const items = await page.getByRole('menuitemradio').allInnerTexts();
  assert.deepEqual(items.map((t) => t.replace('✓', '').trim()), ['Lantern', 'Whole map', 'Answer decisions', 'Control', 'Onboarding', 'Review and merge', 'Send work to agents', 'Understand the product']);
  await page.getByRole('menuitemradio', { name: 'Onboarding' }).click();
  await page.locator('[data-view="flow:onboarding"]').waitFor();
  assert.equal(await node('map').count(), 1, 'a step of the flow');
  assert.equal(await node('tickets').count(), 0, 'a place that is not a step is not drawn');
  assert.ok((await page.locator('g[data-arc^="gap:"]').count()) > 0, 'a step with no way to the next shows the gap');
  await shot('app-map-3-flow');

  await page.getByRole('button', { name: 'View', exact: true }).click();
  await page.getByRole('menuitemradio', { name: 'Whole map' }).click();
  assert.ok(await lit('tickets') && (await lit('sign-in')), 'the whole map is lit');
});

test('Map: a walk of a flow: the pointer starts at the first step, a fork asks which way, and Back and Stop undo', async () => {
  await open('?view=flow:onboarding');
  assert.equal(await page.locator('[data-pointer]').count(), 0, 'no pointer until you walk');
  await page.getByRole('button', { name: '▶ Walk this flow' }).click();
  const at = () => page.locator('[data-fork]').getAttribute('data-fork');
  assert.equal(await page.locator('[data-pointer]').count(), 1);
  assert.equal(await at(), 'onboard', 'the pointer is on the first step');
  const fork = page.getByRole('group', { name: 'Ways out of Onboard a repo' });
  assert.match(await fork.innerText(), /What happens at Onboard a repo\?/i);
  assert.match(await fork.getByRole('button').first().innerText(), /map init[\s\S]*the flow/i, 'the way of the flow first');
  await shot('app-map-11-walk');
  await fork.getByRole('button').first().click();
  assert.equal(await at(), 'cli-init', 'the pointer walks the way');
  assert.equal(await page.getByRole('button', { name: 'Follow' }).count(), 0, 'a click on a way is not a move of the map: the camera still follows');
  const bar = page.getByRole('navigation', { name: 'Walk' });
  await bar.getByRole('button', { name: 'Back' }).click();
  assert.equal(await at(), 'onboard', 'Back goes to the step before');
  await bar.getByRole('button', { name: 'Stop' }).click();
  assert.equal(await page.locator('[data-pointer]').count(), 0, 'Stop ends the walk');
});

test('Map: the check of a door is a dot on the door; open, it shows where it sends a person instead; a walk asks it first', async () => {
  await open('?node=map');
  const dot = page.getByRole('button', { name: /^Check Open a repository, for Map/ });
  await dot.dblclick();
  const arcs = await page.locator('g[data-arc^="check:map>"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-arc')));
  assert.ok(arcs.includes('check:map>map'), 'the door opens: to Map');
  assert.ok(arcs.includes('check:map>sign-in'), 'no session: to Sign in');
  await shot('app-map-12-check');
  await page.getByRole('button', { name: 'Close the check of Map' }).click();
  assert.equal(await page.locator('g[data-arc^="check:map>"]').count(), 0, 'closed again');

  await open('?view=flow:understand');
  await page.getByRole('button', { name: '▶ Walk this flow' }).click();
  const fork = page.locator('[data-fork]');
  assert.match(await fork.innerText(), /Opening Map: what does Open a repository decide\?/i);
  assert.match(await fork.getByRole('button').first().innerText(), /The door opens/i, 'the door opens first: the way of the flow');
});

test('Map: the error layer hides the places that show a failure', async () => {
  await open('?node=repositories');
  assert.equal(await node('handoff-failed').count(), 1);
  await page.getByRole('button', { name: /^Layers/ }).click();
  await page.getByRole('switch', { name: 'Errors' }).click();
  assert.equal(await node('handoff-failed').count(), 0, 'with the error layer off, an error place is not drawn');
  assert.equal(await page.locator('g[data-tone="crit"]').count(), 0, 'nor an error arc');
});

test('Map: one role at a time; an arc to a place the role does not have is locked', async () => {
  await open('?node=map');
  await zoomIn();
  // Map leads to Tickets by its menu: a menu line, locked as an arc is.
  const tickets = page.locator('[data-menu-link="map tickets"]');
  assert.equal(await tickets.getAttribute('data-locked'), null, 'developers have the Tickets page');
  await page.getByRole('button', { name: /^Layers/ }).click();
  await page.getByRole('radio', { name: 'Coding agents' }).click();
  assert.equal(await tickets.getAttribute('data-locked'), 'true', 'agents do not: the line is locked');
  await page.keyboard.press('Escape');
  await shot('app-map-4-role');
});

test('Map: a menu arc is a faint menu line with the menu icon, from the selected place to each place of its menu; the layer hides them', async () => {
  await open('?node=map');
  // Menus are a detail: they show inside a screen.
  await zoomIn();
  const links = await page.locator('[data-menu-link]').evaluateAll((els) => els.map((e) => e.getAttribute('data-menu-link')));
  assert.ok(links.includes('map tickets'), 'Map has the menu: a line to Tickets');
  assert.ok(links.every((l) => l?.split(' ').includes('map')), 'and no line between two other places that have other lines');
  await page.getByRole('button', { name: /^Layers/ }).click();
  await page.getByRole('switch', { name: 'Menu lines' }).click();
  assert.equal(await page.locator('[data-menu-link]').count(), 0, 'with the layer off, no menu line');
  assert.equal(await page.locator('g[data-arc^="menu:"]').count(), 0);
});

test('Map: the trail keeps the places that you selected, and a step of the trail goes back there', async () => {
  await open('?node=repositories');
  await page.getByRole('button', { name: /^Screen Map/ }).click();
  await zoomOut();
  await page.getByRole('button', { name: /^Screen Tickets/ }).click();
  const trail = page.getByRole('navigation', { name: 'Trail' });
  assert.deepEqual((await trail.getByRole('button').allInnerTexts()).map((t) => t.trim()), ['Repositories', 'Map', 'Tickets'], 'any place, with an arc there or not');
  await shot('app-map-5-trail');
  assert.equal(await page.locator('[data-pointer]').count(), 0, 'no pointer');
  await trail.getByRole('button', { name: 'Repositories' }).click();
  assert.equal(await page.getByRole('button', { name: /^Screen Repositories/ }).getAttribute('aria-pressed'), 'true', 'the trail selects the place again');
  assert.equal(await trail.count(), 0, 'one place left: no trail');
});

test('Map: a double-click opens a stack in place; the state selected when it closes is what its card stands for; an action opens in place and says what it does', async () => {
  await open('?node=sign-in');
  assert.equal(await node('sign-in.invite').count(), 0, 'the stack is closed');
  await page.getByRole('button', { name: /^Screen Sign in/ }).dblclick();
  await node('sign-in.invite').waitFor();
  assert.ok(await page.getByText(/Sign in · 5 states/).isVisible());
  await shot('app-map-6-stack');
  await page.getByRole('button', { name: /^State The developer invited you/ }).click();
  await page.getByRole('button', { name: 'Close Sign in' }).click();
  assert.equal(await node('sign-in.invite').count(), 0, 'closed again');
  assert.match(await node('sign-in').innerText(), /state · The developer invited you/, 'the card shows the state selected in it');
  // Accepting the invitation can fail back into Sign in, so the action is in the stack: closed, the card leads on.
  await page.waitForTimeout(350);
  assert.ok(await lit('map'), 'with the arcs of that state, through the action in the stack');

  // Open at the action itself: with the code views gone (D-46), the lantern of Decisions no longer has it in view.
  await open('?node=answer-on-branch');
  await page.getByRole('button', { name: 'Action Answer on the branch' }).dblclick();
  await page.getByRole('button', { name: 'Close Answer on the branch' }).waitFor();
  await page.waitForTimeout(400); // the box grows out of the dot
  assert.ok(await page.getByText('Action · Answer on the branch').isVisible(), 'a box in the place of the dot');
  assert.ok(await page.getByText('Posts the answer on the pull request as the AppMap GitHub App.').isVisible(), 'that says what the action does');
  assert.equal(await page.locator('g[data-arc="answer-on-branch>0"]').count(), 1, 'its arc leaves from the box');
  assert.equal(await page.getByRole('button', { name: /^Module / }).count(), 0, 'and no code (D-177-1)');
  await shot('app-map-7-action');
});

test('Map: details, search, and a selection that moves nothing', async () => {
  await open('?node=tickets');
  await page.getByRole('button', { name: /^Layers/ }).click();
  await page.getByRole('switch', { name: 'Errors' }).waitFor();
  assert.equal(await page.getByRole('switch', { name: 'Technical' }).count(), 0, 'no technical layer (D-177-1)');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Details' }).click();
  const dialog = page.getByRole('dialog');
  const details = await dialog.innerText();
  assert.match(details, /\/r\/:owner\/:repo\/tickets[\s\S]*Ticket Prompt/);
  assert.doesNotMatch(details, /Modules|web\/src\//, 'no modules and no files');
  await shot('app-map-8-details');
  await page.keyboard.press('Escape');

  await page.keyboard.press('/');
  await page.getByPlaceholder('Find a place, a flow or a door…').fill('repositories');
  await page.keyboard.press('Enter');
  await page.waitForURL(/node=repositories/);
  assert.equal(await page.getByRole('button', { name: /^Screen Repositories/ }).getAttribute('aria-pressed'), 'true');

  // A selection moves nothing: the places keep their place, and a place on the screen does not move the map.
  await open('?node=map');
  await page.waitForTimeout(600); // the map eases to where it opens
  // Where a place is on the map, not on the page: the home scrolls, as what needs you is above the map.
  const onMap = async () => {
    const [n, frame] = await Promise.all([node('feature').boundingBox(), page.locator('[role="application"]').boundingBox()]);
    return { x: n!.x - frame!.x, y: n!.y - frame!.y };
  };
  const before = await onMap();
  const map = await page.locator('.react-flow__viewport').getAttribute('style');
  await page.getByRole('button', { name: /^Screen Map/ }).click();
  await page.waitForTimeout(600);
  assert.deepEqual(await onMap(), before, 'a lit place far away stays where it is');
  assert.equal(await page.locator('.react-flow__viewport').getAttribute('style'), map, 'the map does not move');
});

test('Map: zoom has four steps, from the surfaces and how they join to each way with its name; far, every group draws closed', async () => {
  await open('?node=sign-in');
  const zoom = page.getByRole('group', { name: 'Zoom' });
  const lines = () => page.locator('g[data-arc]').count();
  assert.equal(await zoom.innerText().then((t) => t.includes('Screens')), true, 'it opens at the screens');
  const places = await page.locator('[data-node]').count();
  const screensLines = await lines();
  await zoomIn();
  assert.ok(await zoom.innerText().then((t) => t.includes('Inside a screen')));
  const insideLines = await lines();
  assert.ok(screensLines < insideLines, `at the screens, one line between two places (${screensLines} < ${insideLines})`);
  await zoomOut();
  // An open stack: far, it draws closed.
  await page.getByRole('button', { name: /^Screen Sign in/ }).dblclick();
  await node('sign-in.invite').waitFor();
  await zoomOut();
  assert.ok((await page.locator('[data-frame="zone"]').count()) >= 5, 'the zones of a surface');
  assert.ok((await page.locator('[data-node]').count()) >= places, 'every place stays at the zones step');
  const zonesLines = await lines();
  assert.ok(zonesLines < screensLines, `a place joins the zone of another (${zonesLines} < ${screensLines})`);
  await zoomOut();
  assert.ok(await zoom.innerText().then((t) => t.includes('Surfaces')));
  assert.ok((await page.locator('[data-frame="surface"]').count()) >= 4, 'each surface is a frame');
  assert.ok((await page.locator('[data-frame="zone"]').count()) >= 5, 'with its zones as blocks');
  assert.ok((await page.locator('[data-tile="place"]').count()) < places, 'a place in no zone is its name; the places in a zone do not draw');
  assert.equal(await page.locator('[data-node]:not([data-tile])').count(), 0, 'no card');
  assert.ok((await lines()) < zonesLines, `a line joins two zones (${await lines()} < ${zonesLines})`);
  assert.equal(await page.locator('[data-frame="group"]').count(), 0, 'and every group is closed');
  assert.equal(await node('sign-in.invite').count(), 0, 'with no state of it');
  await shot('app-map-9-far');

  await zoomIn();
  await zoomIn();
  assert.ok(await zoom.innerText().then((t) => t.includes('Screens')), 'and in again');
  assert.equal(await page.locator('[data-frame="group"]').count(), 1, 'the stack is still open');
});

test('Map: a zone lights its places, with a copy of each place in no zone that leads in or out', async () => {
  await open('?node=decisions');
  await page.locator('[data-frame="zone"]').getByRole('button', { name: 'Decisions', exact: true }).click();
  const copies = await page.locator('[data-copy-of]').evaluateAll((els) => els.map((e) => e.getAttribute('data-copy-of')));
  assert.ok(copies.length > 0, 'a place in no zone leads into Decisions or out of it');
  assert.ok(await lit('decisions'));
  assert.ok(!(await lit('tickets')), 'another zone is dark');
  await shot('app-map-10-zone');
  await page.locator(`[data-copy-of="${copies[0]}"]`).getByRole('button').first().click();
  assert.equal(await page.locator('[data-copy-of]').count(), 0, 'a click on a copy selects the place itself');
  assert.match(page.url(), new RegExp(`[?&]node=${copies[0]}`));
});

test('Map: the scroll wheel zooms around the pointer, like a map', async () => {
  await open('?node=decisions');
  const zoom = page.getByRole('group', { name: 'Zoom' });
  const box = (await page.locator('[role="application"]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(250);
  assert.ok(await zoom.innerText().then((t) => t.includes('Zones') || t.includes('Surfaces')), 'scrolling down zooms out');
  await page.mouse.wheel(0, -900);
  await page.waitForTimeout(250);
  assert.ok(await zoom.innerText().then((t) => t.includes('Screens') || t.includes('Inside a screen')), 'scrolling up zooms in');
});
