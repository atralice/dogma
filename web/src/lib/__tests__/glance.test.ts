import { describe, test } from 'node:test';
import assert from 'node:assert';
import type { AppMap, Control, Decision, Feature, Surface, Module } from '@appmap/core';
import { buildDecisionsView, buildGlance, buildSurfaceView, buildFeatureView, buildModuleView, buildControlView } from '../glance';

/** A yes/no decision; `answer` adds an answer by `by` on `at`. */
const dq = (n: number, scope: string, extra: Partial<Decision> = {}): Decision => ({
  uid: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  id: `D-${n}`,
  title: `Decision ${n}`,
  question: { type: 'noul', instructions: `Is ${n} on?` },
  scope,
  ...extra,
});


const makeMap = (partial: Partial<AppMap> = {}): AppMap => ({
  config: {
    schema_version: 5,
    name: 'TestApp',
    github: 'test/repo',
    description: 'A test app',
    people: [
      { id: 'toni', name: 'Toni', role: 'Developer' },
      { id: 'agos', name: 'Agos', role: 'Head of Payments' },
    ],
  },
  surfaces: [],
  features: [],
  modules: [],
  flows: [],
  decisions: [],
  control: {},
  tools: {},
  raw: [],
  errors: [],
  ...partial,
});

const createFeature = (id: string, surface: string, title: string = id, extra: Partial<Feature> = {}): Feature => ({
  id,
  surface,
  title,
  what: `What is ${id}`,
  reach: `Open ${id}`,
  entry: [`src/${id}`],
  ...extra,
});

const createSurface = (id: string, title: string = id, extra: Partial<Surface> = {}): Surface => ({
  id,
  title,
  what: `What is ${id}`,
  ...extra,
});

const createModule = (id: string, title: string = id): Module => ({ id, title, paths: [`src/${id}/**`] });

const files = <T extends { id: string }>(dir: string, items: T[]) => items.map(data => ({ file: `${dir}/${data.id}.yaml`, data }));

const mark = (subject: string, decides: 'stakeholder' | 'developer' | 'off-limits' = 'stakeholder') => ({
  subject,
  decides,
  by: 'agos',
  at: '2026-10-05',
});

describe('buildGlance', () => {
  test('includes name and description', () => {
    const glance = buildGlance(makeMap(), []);
    assert.strictEqual(glance.name, 'TestApp');
    assert.strictEqual(glance.description, 'A test app');
  });

  test('counts present parts and modules; deprecated items are hidden', () => {
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a', 'Active'), createSurface('d', 'Old', { deprecated: true })]),
      features: files('features', [
        createFeature('1', 'a'),
        createFeature('2', 'a'),
        createFeature('3', 'a', '3', { deprecated: true }),
        createFeature('4', 'd'),
      ]),
      modules: files('modules', [createModule('api'), createModule('db')]),
    });
    const glance = buildGlance(map, []);
    assert.strictEqual(glance.totals.surfaces, 1);
    assert.strictEqual(glance.totals.features, 2);
    assert.strictEqual(glance.totals.modules, 2);
    assert.strictEqual(glance.totals.deprecatedHidden, 2);
    assert.deepStrictEqual(glance.surfaces.map(s => s.id), ['a']);
  });

  test('flows list their features in step order; internal features are behind the scenes (D-145-4)', () => {
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a', 'Active')]),
      features: files('features', [
        createFeature('join', 'a', 'Join'),
        createFeature('pay', 'a', 'Pay'),
        createFeature('db', 'a', 'Database', { internal: true }),
        createFeature('old', 'a', 'Old', { deprecated: true, internal: true }),
      ]),
      nodes: files('nodes', [
        { id: 'join', kind: 'screen', surface: 'a', title: 'Join', feature: 'join' },
        { id: 'pay', kind: 'screen', surface: 'a', title: 'Pay', feature: 'pay' },
      ]),
      flows: files('flows', [
        { id: 'first', title: 'First week', what: 'A member joins and pays.', steps: [{ node: 'pay' }, { node: 'join' }] },
        { id: 'gone', title: 'Gone', what: 'x', deprecated: true, steps: [{ node: 'join' }] },
      ]),
      control: { critical: [mark('feature:pay')] },
    } as Partial<AppMap>);
    const glance = buildGlance(map, []);
    assert.deepStrictEqual(glance.flows.map(f => [f.id, f.critical, f.features.map(x => x.id)]), [['first', true, ['pay', 'join']]]);
    assert.deepStrictEqual(glance.internal.map(f => f.id), ['db']);
  });

  test('critical counts marks on present items; decisions are counted', () => {
    const control: Control = {
      developer: 'toni',
      stakeholder: 'agos',
      critical: [mark('surface:a'), mark('module:api', 'off-limits'), mark('feature:gone')],
    };
    const decisions: Decision[] = [dq(1, 'global', { answer: { value: 'yes', by: 'agos', at: '2026-10-05' } })];
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a')]),
      features: files('features', [createFeature('1', 'a'), createFeature('gone', 'a', 'gone', { deprecated: true })]),
      modules: files('modules', [createModule('api')]),
      decisions: files('decisions', decisions),
      control,
    });
    const glance = buildGlance(map, []);
    assert.strictEqual(glance.totals.critical, 2);
    assert.strictEqual(glance.totals.decisions, 1);
    assert.strictEqual(glance.surfaces[0].critical, true);
    // A feature inherits its surface's mark.
    assert.strictEqual(glance.surfaces[0].features[0].critical, true);
  });

  test('surfaces sort by feature count, features by title', () => {
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a', 'Small'), createSurface('b', 'Big')]),
      features: files('features', [
        createFeature('1', 'a', 'Only'),
        createFeature('2', 'b', 'Zebra'),
        createFeature('3', 'b', 'Apple'),
      ]),
    });
    const glance = buildGlance(map, []);
    assert.deepStrictEqual(glance.surfaces.map(s => s.title), ['Big', 'Small']);
    assert.deepStrictEqual(glance.surfaces[0].features.map(f => f.title), ['Apple', 'Zebra']);
  });

  test('passes load warnings through', () => {
    const glance = buildGlance(makeMap(), ['load warning']);
    assert.deepStrictEqual(glance.warnings, ['load warning']);
  });
});

describe('buildSurfaceView', () => {
  test('returns null for a deprecated or unknown surface', () => {
    const map = makeMap({ surfaces: files('surfaces', [createSurface('d', 'Old', { deprecated: true })]) });
    assert.strictEqual(buildSurfaceView(map, 'd'), null);
    assert.strictEqual(buildSurfaceView(map, 'nope'), null);
  });

  test('shows reach, owners as people and control; a missing owner is empty', () => {
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a', 'Payments', { reach: 'Trainer app, then Payments', owners: ['agos'] })]),
      features: files('features', [
        createFeature('1', 'a', 'Refunds', { owners: ['toni', 'ghost'] }),
        createFeature('2', 'a', 'Invoices', { reach: undefined }),
      ]),
      control: { developer: 'toni', stakeholder: 'agos', critical: [mark('feature:1')] },
    });
    const view = buildSurfaceView(map, 'a')!;
    assert.strictEqual(view.reach, 'Trainer app, then Payments');
    assert.deepStrictEqual(view.owners, [{ id: 'agos', name: 'Agos', role: 'Head of Payments' }]);
    assert.strictEqual(view.control.critical, false);
    assert.match(view.control.line, /^Not critical\./);
    const refunds = view.features.find(f => f.id === '1')!;
    // Unknown person ids fall back to the id.
    assert.deepStrictEqual(refunds.owners.map(o => [o.id, o.name]), [['toni', 'Toni'], ['ghost', 'ghost']]);
    assert.strictEqual(refunds.critical, true);
    const invoices = view.features.find(f => f.id === '2')!;
    assert.deepStrictEqual(invoices.owners, []);
    assert.strictEqual(invoices.reach, undefined);
  });
});

describe('buildFeatureView', () => {
  test('returns null for a deprecated feature or one on a deprecated surface', () => {
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a'), createSurface('d', 'Old', { deprecated: true })]),
      features: files('features', [createFeature('x', 'a', 'x', { deprecated: true }), createFeature('y', 'd')]),
    });
    assert.strictEqual(buildFeatureView(map, 'x'), null);
    assert.strictEqual(buildFeatureView(map, 'y'), null);
  });

  test('includes reach, entry, modules with titles and control', () => {
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a', 'Surface A')]),
      features: files('features', [createFeature('1', 'a', 'One', { modules: ['api', 'db'], entry: ['src/one', 'src/one.ts'] })]),
      modules: files('modules', [createModule('api', 'API Service'), createModule('db', 'Database')]),
      control: { developer: 'toni', stakeholder: 'agos', critical: [mark('module:db')] },
    });
    const view = buildFeatureView(map, '1')!;
    assert.strictEqual(view.reach, 'Open 1');
    assert.deepStrictEqual(view.entry, ['src/one', 'src/one.ts']);
    assert.deepStrictEqual(view.modules, [{ id: 'api', title: 'API Service' }, { id: 'db', title: 'Database' }]);
    assert.strictEqual(view.surfaceTitle, 'Surface A');
    assert.strictEqual(view.control.critical, true);
    assert.match(view.control.line, /Agos \(stakeholder\) decides/);
    assert.deepStrictEqual(view.owners, []);
  });

  test('shows every related decision with its level: the feature, its modules, its surface, the whole app', () => {
    const decisions: Decision[] = [
      dq(1, 'feature:1', { answer: { value: 'yes', by: 'agos', at: '2026-10-05', why: 'Fewer support tickets.' } }),
      dq(2, 'module:api', { answer: { value: 'no', by: 'agos', at: '2026-10-06', recorded_by: 'toni' } }),
      dq(3, 'feature:2', { answer: { value: 'yes', by: 'agos', at: '2026-10-06' } }),
      dq(4, 'global', { answer: { value: 'yes', by: 'agos', at: '2026-10-06' } }),
      dq(5, 'surface:a'),
    ];
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a')]),
      features: files('features', [createFeature('1', 'a', 'One', { modules: ['api'] }), createFeature('2', 'a')]),
      modules: files('modules', [createModule('api')]),
      decisions: files('decisions', decisions),
    });
    const view = buildFeatureView(map, '1')!;
    // Narrowest first; another feature's decision does not apply; whole-app decisions apply to every feature.
    assert.deepStrictEqual(view.decisions.map(d => [d.id, d.level]), [['D-1', 'feature'], ['D-2', 'module'], ['D-5', 'surface'], ['D-4', 'global']]);
    assert.strictEqual(view.decisions[0].answer?.why, 'Fewer support tickets.');
    assert.strictEqual(view.decisions[0].answer?.label, 'Yes');
    assert.strictEqual(view.decisions[1].answer?.label, 'No');
    assert.strictEqual(view.decisions[1].answer?.byline, 'Agos on 2026-10-06, recorded by Toni');
  });
});

describe('buildModuleView', () => {
  test('lists present features using the module, without kind', () => {
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('a', 'Surface A'), createSurface('d', 'Old', { deprecated: true })]),
      features: files('features', [
        createFeature('1', 'a', 'Feature One', { modules: ['api'] }),
        createFeature('2', 'a', 'Feature Two', { modules: ['api', 'db'] }),
        createFeature('3', 'a', 'Feature Three', { modules: ['db'] }),
        createFeature('4', 'a', 'Deprecated', { modules: ['api'], deprecated: true }),
        createFeature('5', 'd', 'On old surface', { modules: ['api'] }),
      ]),
      modules: files('modules', [createModule('api', 'API Service')]),
    });
    const view = buildModuleView(map, 'api')!;
    assert.deepStrictEqual(view.usedByFeatures.map(f => f.title), ['Feature One', 'Feature Two']);
    assert.strictEqual(view.usedByFeatures[0].surfaceTitle, 'Surface A');
    assert.deepStrictEqual(view.paths, ['src/api/**']);
    assert.ok(!('kind' in view));
  });
});

describe('buildControlView', () => {
  test('names people, marks, always-ask defaults and tools without values', () => {
    const map = makeMap({
      surfaces: files('surfaces', [createSurface('pay', 'Payments')]),
      control: {
        developer: 'toni',
        stakeholder: 'agos',
        critical: [{ ...mark('surface:pay'), recorded_by: 'toni' }, mark('module:secrets', 'off-limits')],
        always_ask: [{ id: 'emails', text: 'The change sends email to users.', by: 'agos', at: '2026-10-05' }],
      },
      tools: {
        tools: [
          { id: 'db', name: 'Staging DB', kind: 'database', reaches: 'staging data', mode: 'read', who: 'agents', how: 'psql $DATABASE_URL', env: ['DATABASE_URL'], status: 'granted' },
          { id: 'deploy', name: 'Deploy', kind: 'deploy', reaches: 'production', mode: 'write', who: 'developer', how: 'railway up', status: 'missing' },
        ],
      },
    });
    const view = buildControlView(map);
    assert.deepStrictEqual(view.developer, { name: 'Toni', role: 'Developer' });
    assert.deepStrictEqual(view.stakeholder, { name: 'Agos', role: 'Head of Payments' });

    assert.deepStrictEqual(view.critical[0], {
      subject: 'surface:pay',
      title: 'Payments',
      decides: 'Agos (stakeholder)',
      attribution: 'by Agos on 2026-10-05, recorded by Toni',
    });
    assert.strictEqual(view.critical[1].decides, 'nobody: off limits to agents');

    assert.strictEqual(view.alwaysAsk.filter(a => a.isDefault).length, 3);
    const own = view.alwaysAsk.find(a => a.id === 'emails')!;
    assert.strictEqual(own.isDefault, false);
    assert.strictEqual(own.attribution, 'by Agos on 2026-10-05');

    const tools = view.toolGroups.flatMap(g => g.tools);
    assert.strictEqual(view.toolGroups[0].label, 'Databases');
    assert.deepStrictEqual(view.toolGroups[0].tools.map(t => [t.id, t.who, t.status]), [['db', 'Agents', 'granted']]);
    assert.strictEqual(tools[1].who, 'Developer only');
    // Env var names are shown so a developer can set them up; values never exist in the map.
    assert.deepStrictEqual(tools[0].env, ['DATABASE_URL']);
  });

  test('a map without control has no people and only the default always-ask items', () => {
    const view = buildControlView(makeMap());
    assert.strictEqual(view.developer, undefined);
    assert.strictEqual(view.stakeholder, undefined);
    assert.deepStrictEqual(view.critical, []);
    assert.ok(view.toolGroups.every(g => g.tools.length === 0));
    assert.ok(view.alwaysAsk.every(a => a.isDefault));
  });
});

describe('buildDecisionsView', () => {
  test('groups decisions like the map, with states, labels and default assignees', () => {
    const map = makeMap({
      config: {
        schema_version: 5,
        name: 'bloc',
        people: [{ id: 'toni', name: 'Toni' }, { id: 'agos', name: 'Agos' }, { id: 'bot', name: 'Bot', agent: true }],
        apps: [{ id: 'web', title: 'Web app' }],
        audiences: [{ id: 'trainer', title: 'Trainers' }],
      },
      surfaces: files('surfaces', [createSurface('a', 'Trainer', { appears_in: ['web'], audiences: ['trainer'] })]),
      features: files('features', [createFeature('1', 'a', 'Payments', { modules: ['api'] })]),
      modules: files('modules', [createModule('api', 'API Service')]),
      control: { developer: 'toni', stakeholder: 'agos', critical: [mark('feature:1')] },
      decisions: files('decisions', [
        dq(1, 'global', { answer: { value: 'yes', by: 'agos', at: '2026-10-05' } }),
        dq(2, 'feature:1', {
          question: { type: 'choice', instructions: 'Which grace period?', criteria: { five: 'Five days.', none: 'No grace.' } },
          proposed: { value: 'five', by: 'bot', at: '2026-10-05' },
        }),
        dq(3, 'module:api'),
      ]),
    });
    const view = buildDecisionsView(map);
    assert.deepStrictEqual(view.all.map(d => [d.id, d.state, d.assignee?.name]), [
      ['D-1', 'answered', 'Agos'],
      ['D-2', 'proposed', 'Agos'],
      ['D-3', 'open', 'Toni'],
    ]);
    assert.strictEqual(view.all[1].proposed?.label, 'Five days.');
    const ids = (uids: string[]) => uids.map(uid => view.all.find(d => d.uid === uid)!.id);
    assert.deepStrictEqual(view.groups.surfaces.map(g => [g.title, ids(g.uids)]), [
      ['Whole app', ['D-1']],
      ['Trainer', ['D-2']],
      ['Code: API Service', ['D-3']],
    ]);
    assert.deepStrictEqual(view.groups.apps.map(g => g.title), ['Whole app', 'Web app', 'Code: API Service']);
    assert.deepStrictEqual(view.groups.roles.map(g => g.title), ['Whole app', 'Trainers', 'Code: API Service']);
    assert.deepStrictEqual(view.groups.flows.map(g => g.title), ['Whole app', 'In no flow', 'Code: API Service']);
    const inFlow = buildDecisionsView({ ...map, flows: files('flows', [{ id: 'pay', title: 'Pay', what: 'x', steps: [{ feature: '1' }] }]) });
    assert.deepStrictEqual(inFlow.groups.flows.map(g => [g.key, g.title]), [['global', 'Whole app'], ['flow:pay', 'Pay'], ['module:api', 'Code: API Service']]);

    // Decisions about a flow or a role (D-30).
    const scoped = { ...map, flows: files('flows', [{ id: 'pay', title: 'Pay', what: 'x', steps: [{ feature: '1' }] }]), decisions: files('decisions', [dq(4, 'flow:pay'), dq(5, 'role:trainer')]) };
    const sv = buildDecisionsView(scoped);
    assert.deepStrictEqual(sv.all.map(d => d.scopeTitle), ['Flow: Pay', 'Role: Trainers']);
    const sids = (uids: string[]) => uids.map(uid => sv.all.find(d => d.uid === uid)!.id);
    const of = (view: keyof typeof sv.groups) => sv.groups[view].map(g => [g.key, g.title, g.kind, sids(g.uids)]);
    assert.deepStrictEqual(of('surfaces'), [['flow:pay', 'Flow: Pay', 'flow', ['D-4']], ['role:trainer', 'Role: Trainers', 'role', ['D-5']]]);
    assert.deepStrictEqual(of('flows'), [['flow:pay', 'Pay', 'flow', ['D-4', 'D-5']]], 'trainers see feature 1, a step of Pay');
    assert.deepStrictEqual(of('roles'), [['role:trainer', 'Trainers', 'role', ['D-4', 'D-5']]]);
    assert.deepStrictEqual(of('apps'), [['app:web', 'Web app', 'app', ['D-4', 'D-5']]]);
    // A flow decision waits for the stakeholder when a step is critical (feature 1 is); a role decision waits for the developer.
    assert.deepStrictEqual(sv.all.map(d => d.assignee?.name), ['Agos', 'Toni']);

    // The feature page lists them under "Its flows" and "Its roles".
    const fv = buildFeatureView(scoped, '1')!;
    assert.deepStrictEqual(fv.decisions.map(d => [d.id, d.level]), [['D-4', 'flow'], ['D-5', 'role']]);
  });

  test('a follow-up ticket shows as a link, and its state comes from GitHub', () => {
    const url = 'https://github.com/atralice/gb/issues/27';
    const map = makeMap({ decisions: files('decisions', [dq(1, 'global', { answer: { value: 'yes', by: 'toni', at: '2026-10-05' }, follow_up: url })]) });
    const view = buildDecisionsView(map);
    assert.deepStrictEqual(view.all[0].followUp, { url, label: '#27', state: undefined });
    const filled = buildDecisionsView(map, { [url]: 'open' });
    assert.strictEqual(filled.all[0].followUp?.state, 'open');

  });
});

describe('e2e coverage', () => {
  // Payments lists e2e tests; roster does not. Module billing is critical and covered; module admin is critical and has none.
  const map = makeMap({
    surfaces: files('surfaces', [createSurface('trainer', 'Trainer')]),
    features: files('features', [
      createFeature('payments', 'trainer', 'Payments', { modules: ['billing'], tests: ['e2e/payments.spec.ts'] }),
      createFeature('roster', 'trainer', 'Roster', { modules: ['admin'] }),
      createFeature('old', 'trainer', 'Old', { deprecated: true, tests: ['e2e/old.spec.ts'] }),
    ]),
    modules: files('modules', [createModule('billing', 'Billing'), createModule('admin', 'Admin')]),
    control: { developer: 'toni', stakeholder: 'agos', critical: [mark('module:billing'), mark('module:admin'), mark('feature:roster')] },
  });

  test('a feature shows its files; a surface or module counts its present features', () => {
    assert.deepStrictEqual(buildFeatureView(map, 'payments')!.e2e, { tests: ['e2e/payments.spec.ts'], line: '1 e2e test file', covered: true, gap: false });
    assert.deepStrictEqual(buildFeatureView(map, 'roster')!.e2e, { tests: [], line: 'No e2e tests', covered: false, gap: true });
    assert.equal(buildSurfaceView(map, 'trainer')!.e2e.line, '1 of 2 features have e2e tests', 'a deprecated feature does not count');
    assert.deepStrictEqual(buildSurfaceView(map, 'trainer')!.features.map(f => [f.id, f.e2e]), [['payments', true], ['roster', false]]);
    assert.equal(buildModuleView(map, 'admin')!.e2e.line, 'No e2e tests: none of 1 feature has them');
    assert.equal(buildModuleView(map, 'admin')!.e2e.gap, true);
  });

  test('the Control page lists critical parts and modules with no e2e tests', () => {
    assert.deepStrictEqual(buildControlView(map).e2e, {
      features: 2,
      covered: 1,
      gaps: [
        { subject: 'module:admin', title: 'Admin' },
        { subject: 'feature:roster', title: 'Roster' },
      ],
    });
  });
});

describe('decision cards', () => {
  test('each option carries its card and refusal', () => {
    const card = { gain: 'G', cost: 'C', when: 'W', example: 'E', reverse: { cost: 'easy' as const, why: 'Y' } };
    const d = dq(9, 'global', {
      question: { type: 'choice', instructions: 'Which?', criteria: { a: 'Option A', b: 'Option B' } },
      proposed: { value: 'a', by: 'agos', at: '2026-10-05', why: 'Simpler.' },
      options: { a: card, b: card },
      refused: [{ value: 'b', why: 'Too slow.', by: 'agos', at: '2026-10-06' }],
    });
    const view = buildDecisionsView(makeMap({ decisions: [{ file: 'decisions/x.yaml', data: d }] })).all[0];
    assert.deepEqual(view.options[0], { value: 'a', label: 'Option A', card });
    assert.deepEqual(view.options[1].refused, { why: 'Too slow.', by: 'Agos', at: '2026-10-06' });
  });
});

describe('control: setup requirements', () => {
  test('grouped by kind, required first, with the Check and Set up prompts; names only', () => {
    const map = makeMap({
      requirements: [
        { id: 'sentry', kind: 'env', name: 'SENTRY_DSN', description: 'Errors.', required: false, environments: ['production'], secret: false, get: 'Sentry' },
        { id: 'key', kind: 'env', name: 'API_KEY', description: 'The API.', required: true, environments: ['local', 'preview'], secret: true, get: 'Ask Agos', owner: 'agos' },
        { id: 'node', kind: 'cli', name: 'node', description: 'Runs it.', required: true, version: '22', install: 'nvm install 22', check: 'node --version', get: 'nvm install 22' },
      ],
    });
    const { groups, checkAll } = buildControlView(map).requirements;
    assert.deepEqual(groups.map((g) => [g.title, g.items.map((r) => r.name)]), [['Environment variables', ['API_KEY', 'SENTRY_DSN']], ['Command-line tools', ['node']]]);
    const key = groups[0].items[0];
    assert.deepEqual(key.environments, ['local', 'preview']);
    assert.equal(key.owner, 'Agos');
    assert.ok(key.setupPrompt.startsWith('Set up `API_KEY` on this machine. Follow `Ask Agos`.'));
    assert.equal(groups[1].items[0].version, '22');
    assert.ok(checkAll.includes('1. API_KEY (env, required)'));
    assert.deepEqual(buildControlView(makeMap()).requirements.groups, []);
  });
});
