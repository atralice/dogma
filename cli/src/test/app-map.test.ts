import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { buildGraph, featureFlows, flowFeatures, flowLine, flowNodes, formatCheck, systemMap } from '@appmap/core';
import { check, load, validate } from '../cli-adapter.js';

// The app map (docs/design/APP_MAP.md): nodes, arcs, doors, states, sources and map zones, and the graph that core derives.

type Files = Record<string, string>;

function repo(files: Files): string {
  const root = mkdtempSync(join(tmpdir(), 'appmap-app-map-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

/** A small app: a landing page, sign up with three states, an action that branches, an email, a locked dashboard behind a door check, a checkout, a CLI and a daily job. */
const APP: Files = {
  '.map/appmap.yaml': `schema_version: 5
name: acme
people:
  - { id: dev, name: Dev }
audiences:
  - { id: member, title: Members }
  - { id: owner, title: Owners }
start: landing
`,
  '.map/control.yaml': 'developer: dev\n',
  '.map/surfaces/web.yaml': 'id: web\ntitle: Web app\nwhat: The web app.\nreach: Open acme.com.\n',
  '.map/surfaces/cli.yaml': 'id: cli\ntitle: CLI\nwhat: The terminal.\nreach: Run acme.\n',
  '.map/features/signup.yaml': 'id: signup\nsurface: web\ntitle: Sign up\nwhat: People make an account.\nreach: Select Start free.\nentry: [src/app/signup/page.tsx]\nmodules: [accounts]\n',
  '.map/modules/accounts.yaml': 'id: accounts\ntitle: Accounts\npaths: [src/lib/accounts/**]\ndeps: [email]\nreads: [db]\nwrites: [db]\n',
  '.map/modules/email.yaml': 'id: email\ntitle: Email\npaths: [src/lib/email/**]\ncalls: [mailer]\n',
  '.map/modules/pages.yaml': 'id: pages\ntitle: Pages\npaths: [src/app/**]\n',
  '.map/sources/db.yaml': 'id: db\nkind: data\ntitle: Our database\nwhat: users and sessions\n',
  '.map/sources/mailer.yaml': 'id: mailer\nkind: service\ntitle: Email provider\n',
  '.map/zones/account.yaml': 'id: account\ntitle: Account\nsurface: web\n',
  '.map/nodes/landing.yaml': `id: landing
kind: screen
surface: web
title: Landing
modules: [pages]
door: { address: /, main: true }
arcs:
  - { name: Start free, to: sign-up, control: cta }
  - { name: See pricing, to: sign-up, control: link }
  - { name: Log in, to: log-in, control: link, menu: true }
`,
  '.map/nodes/sign-up.yaml': `id: sign-up
kind: screen
surface: web
zone: account
title: Sign up
entry: [src/app/signup/page.tsx]
feature: signup
door: { address: /signup }
arcs:
  - { name: Create account, to: create-account, control: cta, inputs: [Name, Work email, Password] }
states:
  - { id: check-email, title: check your email }
  - id: email-in-use
    title: Email already in use
    error: true
`,
  '.map/nodes/create-account.yaml': `id: create-account
kind: action
title: Create account
feature: signup
arcs:
  - { to: sign-up.check-email }
  - { to: sign-up.email-in-use }
  - { name: sends the confirm email, to: confirm-email, kind: side-effect }
`,
  '.map/nodes/confirm-email.yaml': `id: confirm-email
kind: message
channel: email
title: "Email: confirm"
modules: [email]
arcs:
  - { name: Confirm, to: dashboard, control: cta }
`,
  '.map/nodes/log-in.yaml': `id: log-in
kind: screen
surface: web
title: Log in
door: { address: /login, main: true }
arcs:
  - { name: Log in, to: dashboard, control: cta }
`,
  '.map/nodes/dashboard.yaml': `id: dashboard
kind: screen
surface: web
title: Dashboard
roles: [member, owner]
door: { address: /app, action: open-app }
arcs:
  - { name: Upgrade, to: checkout, control: button }
`,
  '.map/nodes/open-app.yaml': `id: open-app
kind: action
title: Check the session
modules: [accounts]
arcs:
  - { to: log-in }
`,
  '.map/nodes/checkout.yaml': `id: checkout
kind: third-party
owner: Stripe
title: Stripe Checkout
roles: [owner]
arcs:
  - { to: dashboard }
  - { to: card-declined }
`,
  '.map/nodes/card-declined.yaml': 'id: card-declined\nkind: screen\nsurface: web\ntitle: Card declined\nerror: true\n',
  '.map/nodes/acme-cli.yaml': `id: acme-cli
kind: cli
surface: cli
title: acme (CLI)
door: { address: acme, main: true }
arcs:
  - { name: acme login, to: log-in, control: plain }
`,
  '.map/nodes/digest-job.yaml': `id: digest-job
kind: action
title: Daily digest
door: { schedule: "every day, 08:00" }
arcs:
  - { to: confirm-email, kind: side-effect }
`,
  '.map/flows/join.yaml': `id: join
title: Join
what: A person makes an account and reaches the dashboard.
steps:
  - node: landing
  - node: sign-up
  - node: sign-up.check-email
  - node: confirm-email
  - node: dashboard
`,
  'src/app/signup/page.tsx': 'export default 1;\n',
  'src/lib/accounts/index.ts': 'export const a = 1;\n',
  'src/lib/email/index.ts': 'export const e = 1;\n',
};

/** APP with some files replaced; `null` removes one. */
const variant = (over: Record<string, string | null>): Files => {
  const files = { ...APP };
  for (const [k, v] of Object.entries(over)) v === null ? delete files[k] : (files[k] = v);
  return files;
};
const has = (list: string[], text: string) => list.some(e => e.includes(text));

test('app map - a valid map with every kind of node passes', async () => {
  const result = await validate(repo(APP));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

test('system map - an app uses the modules of its features, modules use modules and sources, and no file path shows (D-68, D-69)', async () => {
  const { map } = await load(repo(APP));
  const sys = systemMap(map);
  const arc = (from: string, to: string) => sys.arcs.find(a => a.from === from && a.to === to)?.kind;
  assert.equal(arc('app:web', 'module:accounts'), 'uses', 'Sign up is on the web app and runs on Accounts');
  assert.equal(arc('module:accounts', 'module:email'), 'uses');
  assert.equal(arc('module:accounts', 'source:db'), 'reads-writes');
  assert.equal(arc('module:email', 'source:mailer'), 'calls');
  assert.equal(sys.nodes.find(n => n.id === 'source:mailer')?.owner, 'third-party', 'a service is a third party by default');
  assert.ok(!JSON.stringify(sys).includes('src/'), 'no file path goes to the page');
});

test('app map - the graph derives weight, lock, error arcs, doors, states and the start', async () => {
  const { map } = await load(repo(APP));
  const g = buildGraph(map);
  const arc = (from: string, name: string) => g.arcs.find(a => a.from === from && a.name === name)!;
  assert.equal(arc('landing', 'Start free').weight, 10, 'a filled button weighs 10');
  assert.equal(arc('landing', 'See pricing').weight, 2, 'a text link weighs 2');
  assert.equal(g.arcs.filter(a => a.from === 'landing' && a.to === 'sign-up').length, 2, 'two controls to one place are two arcs');
  assert.equal(arc('landing', 'Log in').menu, true);
  assert.deepEqual(arc('sign-up', 'Create account').inputs, ['Name', 'Work email', 'Password']);
  assert.deepEqual(arc('dashboard', 'Upgrade').lock, ['owner'], 'the lock comes from the roles of the node it lands on');
  const fromAction = g.arcs.filter(a => a.from === 'create-account');
  assert.deepEqual(fromAction.map(a => [a.to, a.error, a.kind, a.weight]), [
    ['sign-up.check-email', false, 'move', null],
    ['sign-up.email-in-use', true, 'move', null],
    ['confirm-email', false, 'side-effect', null],
  ]);
  const state = g.nodes.find(n => n.id === 'sign-up.email-in-use')!;
  assert.equal(state.kind, 'state');
  assert.equal(state.screen, 'sign-up');
  assert.equal(state.address, undefined, 'a state has no address');
  assert.deepEqual(g.nodes.find(n => n.id === 'sign-up')!.states, ['sign-up.check-email', 'sign-up.email-in-use']);
  const door = g.arcs.find(a => a.id === 'door:dashboard')!;
  assert.deepEqual([door.from, door.kind, door.address, door.lock], [null, 'door', '/app', ['member', 'owner']]);
  assert.equal(g.arcs.find(a => a.id === 'door:digest-job')!.schedule, 'every day, 08:00', 'a clock door');
  assert.deepEqual(g.mainDoors, ['acme-cli', 'landing', 'log-in']);
  assert.deepEqual(g.surfaceDoors, { cli: 'acme-cli', web: 'landing' });
  assert.equal(g.start, 'landing');
  assert.ok(!JSON.stringify(g).includes('src/app/'), 'the graph has no file paths (D-177-1)');
});

test('app map - a flow is a line of nodes, with the heaviest arc between two steps', async () => {
  const { map } = await load(repo(APP));
  const g = buildGraph(map);
  const flow = map.flows[0].data;
  const steps = flowNodes(map, flow).map(s => s.node);
  const line = flowLine(g, steps);
  assert.deepEqual(line[0], { from: 'landing', to: 'sign-up', arcs: ['landing>0'] }, 'Start free, not See pricing');
  assert.deepEqual(line[1].arcs, ['sign-up>0', 'create-account>0'], 'through the action dot');
  assert.equal(line[2].arcs, null, 'no arc from check your email to the email: the map says so');
  assert.deepEqual(line[3].arcs, ['confirm-email>0']);
  assert.deepEqual(flowFeatures(map, flow).map(s => s.feature.id), ['signup'], 'a feature is a step through its nodes');
  assert.deepEqual(featureFlows(map, 'signup').map(f => [f.step, f.steps]), [[2, 5]], 'a flow of nodes counts its nodes: Sign up is step 2 of 5');
});

test('app map - map check names the nodes of a file, and their code is mapped', async () => {
  const root = repo(APP);
  const { map, result } = await check(root, ['src/app/signup/page.tsx']);
  assert.deepEqual(result.files[0].nodes.map(n => n.id), ['sign-up']);
  assert.match(formatCheck(map, result), /feature signup.*screen sign-up/);
  const { result: other } = await check(repo(variant({ '.map/features/signup.yaml': null, '.map/modules/pages.yaml': null, '.map/nodes/sign-up.yaml': APP['.map/nodes/sign-up.yaml'].replace('feature: signup\n', ''), '.map/nodes/create-account.yaml': APP['.map/nodes/create-account.yaml'].replace('feature: signup\n', ''), '.map/nodes/landing.yaml': APP['.map/nodes/landing.yaml'].replace('modules: [pages]\n', '') })), ['src/app/signup/page.tsx']);
  assert.deepEqual(other.unmapped, [], 'a node entry maps its file');
});

const node = (file: string, text: string) => ({ [`.map/nodes/${file}.yaml`]: text });

const CASES: Array<[string, Record<string, string | null>, string]> = [
  ['an arc names a node that exists', node('landing', 'id: landing\nkind: screen\nsurface: web\ntitle: Landing\ndoor: { address: /, main: true }\narcs:\n  - { name: Go, to: nowhere }\n'), 'unknown node "nowhere"'],
  ['an arc from a screen has the text of its control', node('landing', 'id: landing\nkind: screen\nsurface: web\ntitle: Landing\ndoor: { address: /, main: true }\narcs:\n  - { to: sign-up }\n'), 'missing: the text of the control'],
  ['a side effect leaves from an action', node('log-in', 'id: log-in\nkind: screen\nsurface: web\ntitle: Log in\ndoor: { address: /login, main: true }\narcs:\n  - { name: Log in, to: dashboard, kind: side-effect }\n'), 'a side effect leaves from an action'],
  ['the screenshot of a control exists', node('log-in', 'id: log-in\nkind: screen\nsurface: web\ntitle: Log in\ndoor: { address: /login, main: true }\narcs:\n  - { name: Log in, to: dashboard, picture: shots/log-in.png }\n'), '[arcs[0].picture]: "shots/log-in.png" does not exist'],
  ['a picture for each view names phone or desktop (D-66)', node('log-in', 'id: log-in\nkind: screen\nsurface: web\ntitle: Log in\ndoor: { address: /login, main: true }\npicture: { tablet: shots/a.png }\n'), '[picture.tablet]: a picture has one of: phone, desktop'],
  ['each picture of a view exists (D-66)', node('log-in', 'id: log-in\nkind: screen\nsurface: web\ntitle: Log in\ndoor: { address: /login, main: true }\npicture: { phone: shots/phone.png }\n'), '[picture.phone]: "shots/phone.png" does not exist'],
  ['the view of a surface is phone or desktop (D-71)', { '.map/surfaces/web.yaml': 'id: web\ntitle: Web app\nwhat: The web app.\nreach: Open acme.com.\nview: watch\n' }, '[view]: expected one of: phone, desktop'],
  ['a control is on the scale', node('log-in', 'id: log-in\nkind: screen\nsurface: web\ntitle: Log in\ndoor: { address: /login, main: true }\narcs:\n  - { name: Log in, to: dashboard, control: huge }\n'), '[arcs[0].control]: expected one of: cta'],
  ['a clock door is on an action', node('log-in', 'id: log-in\nkind: screen\nsurface: web\ntitle: Log in\ndoor: { schedule: daily, main: true }\n'), 'a clock door opens an action'],
  ['a door has an address or a schedule, not both', node('digest-job', 'id: digest-job\nkind: action\ntitle: Daily digest\ndoor: { schedule: daily, address: /cron }\n'), 'not both'],
  ['the dot of a door is an action', node('dashboard', 'id: dashboard\nkind: screen\nsurface: web\ntitle: Dashboard\ndoor: { address: /app, action: log-in }\n'), 'door.action names the action that checks the door'],
  ['a screen with states is not an error', node('sign-up', APP['.map/nodes/sign-up.yaml'].replace('title: Sign up\n', 'title: Sign up\nerror: true\n')), 'a screen with states is not an error'],
  ['only a screen has states', node('checkout', APP['.map/nodes/checkout.yaml'] + 'states:\n  - { id: paying, title: Paying }\n'), 'only a screen has states'],
  ['a state has no door', node('sign-up', APP['.map/nodes/sign-up.yaml'].replace('  - { id: check-email, title: check your email }', '  - { id: check-email, title: check your email, door: { address: /check } }')), 'a state has no door'],
  ['roles are audience ids', node('dashboard', APP['.map/nodes/dashboard.yaml'].replace('roles: [member, owner]', 'roles: [admin]')), 'unknown role "admin"'],
  ['a node id has no dot', { '.map/nodes/odd.yaml': 'id: o.dd\nkind: action\ntitle: Odd\n' }, 'must not have a dot'],
  ['a screen is in a surface', node('card-declined', 'id: card-declined\nkind: screen\ntitle: Card declined\nerror: true\n'), 'a screen or a CLI is in a surface'],
  ['a third-party page names its company', node('checkout', APP['.map/nodes/checkout.yaml'].replace('owner: Stripe\n', '')), 'the company that owns the page'],
  ['a zone is in the surface of its node', { '.map/zones/account.yaml': 'id: account\ntitle: Account\nsurface: cli\n' }, 'is in surface "cli", not in "web"'],
  ['a module reads data and calls services', { '.map/modules/email.yaml': 'id: email\ntitle: Email\npaths: [src/lib/email/**]\nreads: [mailer]\n' }, '"mailer" is a service'],
  ['a flow step names a node that exists', { '.map/flows/join.yaml': 'id: join\ntitle: Join\nwhat: x\nsteps:\n  - node: lobby\n' }, 'unknown node "lobby"'],
  ['start names a main door', { '.map/appmap.yaml': APP['.map/appmap.yaml'].replace('start: landing', 'start: sign-up') }, '"sign-up" has no main door'],
];

for (const [rule, over, error] of CASES) {
  test(`app map - ${rule}`, async () => {
    const result = await validate(repo(variant(over)));
    assert.ok(has(result.errors, error), `expected "${error}" in:\n${result.errors.join('\n')}`);
  });
}

test('app map - a flow step names a node, not a feature (D-42)', async () => {
  const result = await validate(repo(variant({ '.map/flows/join.yaml': 'id: join\ntitle: Join\nwhat: x\nsteps:\n  - feature: signup\n' })));
  assert.ok(has(result.errors, 'a step names a node of the app map (D-42)'));
});

test('app map - a screen shows the picture of its view, from its surface or its own (D-71, D-66)', async () => {
  const root = repo({
    ...APP,
    '.map/surfaces/web.yaml': 'id: web\ntitle: Web app\nwhat: The web app.\nreach: Open acme.com.\nview: phone\n',
    '.map/nodes/landing.yaml': APP['.map/nodes/landing.yaml'].replace('modules: [pages]\n', 'modules: [pages]\npicture: { phone: shots/p.png, desktop: shots/d.png }\n'),
    'shots/p.png': 'x',
    'shots/d.png': 'x',
  });
  const { map } = await load(root);
  const landing = buildGraph(map).nodes.find((n) => n.id === 'landing')!;
  assert.equal(landing.view, 'phone');
  assert.equal(landing.picture, 'shots/p.png');
  assert.deepEqual(landing.pictures, { phone: 'shots/p.png', desktop: 'shots/d.png' });
  const result = await validate(root);
  assert.ok(!result.errors.some((e) => e.includes('picture')), result.errors.join('\n'));
});


test('scenes - a story ends at the first line that ends with "};", and a map tag must name a screen or a state (D-72)', async () => {
  const scene = `import SignUp from "@/app/signup/SignUp";
const meta = { title: "Account/Sign up", component: SignUp, args: { plan: "free" } } satisfies Meta<typeof SignUp>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { tags: ["map:sign-up"] };

export const CheckEmail: Story = {
  name: "Check your email",
  tags: ["map:sign-up.check-email", "autodocs"],
  play: async () => {
    if (done) { return; };
  },
};

export const Gone: Story = { tags: ["map:sign-up.gone"] };
`;
  const { map } = await load(repo({ ...APP, '.map/scenes/sign-up.stories.tsx': scene, '.map/scenes/empty.stories.tsx': 'export default {};\n' }));
  const stories = map.scenes?.find(s => s.file === 'sign-up.stories.tsx')?.stories ?? [];
  assert.deepEqual(stories.map(s => [s.id, s.name, s.states]), [
    ['sign-up--default', 'Default', ['sign-up']],
    ['sign-up--check-email', 'Check your email', ['sign-up.check-email']],
    ['sign-up--gone', 'Gone', ['sign-up.gone']],
  ]);
  assert.equal(stories[0].componentPath, './src/app/signup/SignUp.tsx');
  assert.equal(stories[0].title, 'Account/Sign up');

  const result = await validate(repo({ ...APP, '.map/scenes/sign-up.stories.tsx': scene, '.map/scenes/empty.stories.tsx': 'export default {};\n' }));
  assert.deepEqual(result.errors, ['scenes/sign-up.stories.tsx [Gone]: map:sign-up.gone names no screen or state of the map']);
  assert.ok(result.warnings.some(w => w.startsWith('scenes/empty.stories.tsx [stories]')));
});
