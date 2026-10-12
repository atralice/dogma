import { test } from 'node:test';
import assert from 'node:assert';
import type { AppMap, Feature } from '@appmap/core';
import { buildE2EPrompt } from '../e2e-prompt';
import { buildE2EDashboard, buildE2ETabView } from '../e2e-dashboard';

const feature = (id: string, extra: Partial<Feature> = {}): Feature => ({ id, surface: 'trainer', title: id[0].toUpperCase() + id.slice(1), what: `Trainers use ${id}.`, reach: `Trainer app, then ${id}.`, entry: [`src/${id}`], ...extra });
const files = <T extends { id: string }>(dir: string, items: T[]) => items.map(data => ({ file: `${dir}/${data.id}.yaml`, data }));
const mark = (subject: string) => ({ subject, decides: 'stakeholder' as const, by: 'agos', at: '2026-10-05' });

const map: AppMap = {
  config: { schema_version: 5, name: 'bloc', github: 'atralice/gb', people: [{ id: 'agos', name: 'Agos' }] },
  surfaces: files('surfaces', [{ id: 'trainer', title: 'Trainer', what: 'Trainers' }]),
  features: files('features', [
    feature('payments', { modules: ['billing'], tests: ['e2e/trainer.spec.ts'] }),
    feature('roster', { tests: ['e2e/trainer.spec.ts'] }),
    feature('invoices', { modules: ['billing'] }),
  ]),
  modules: files('modules', [
    { id: 'billing', title: 'Billing', paths: ['src/billing/**'] },
    { id: 'admin', title: 'Admin', paths: ['src/admin/**'] },
  ]),
  flows: [],
  decisions: [],
  control: { stakeholder: 'agos', critical: [mark('feature:invoices'), mark('module:admin')] },
  tools: {},
  raw: [],
  errors: [],
};

test('e2e prompt - a feature: what to test, the runner the repo uses, the map file, control and proof', () => {
  const p = buildE2EPrompt(map, 'feature:invoices')!;
  assert.ok(p.startsWith('Add e2e tests for feature:invoices (Invoices) in atralice/gb.'));
  assert.ok(p.includes('run `map pack feature:invoices`'));
  assert.ok(p.includes('Control: Critical. Agos (stakeholder) decides.'));
  assert.ok(p.includes('  Reach: Trainer app, then invoices.'));
  assert.ok(p.includes('  Map file: .map/features/invoices.yaml'));
  assert.ok(p.includes('The map lists these e2e tests: e2e/trainer.spec.ts. Follow their runner and style.'));
  assert.ok(p.includes('`map proof feature:invoices`'));
  assert.ok(p.includes('Do not change the behavior of the app to make a test pass.'));
});

test('e2e prompt - a module lists only its features with no e2e tests; a module with no features asks for the feature first', () => {
  const module = buildE2EPrompt(map, 'module:billing')!;
  assert.ok(module.includes('- Invoices (feature:invoices)'));
  assert.ok(!module.includes('- Payments (feature:payments)'), 'payments already lists tests');
  assert.ok(module.includes('`map proof feature:invoices`'));
  assert.ok(buildE2EPrompt(map, 'module:admin')!.includes('No feature in the map uses module:admin'));
  assert.equal(buildE2EPrompt(map, 'feature:nope'), null);
});

test('e2e prompt - with no e2e tests in the map, the agent asks before it adds a runner', () => {
  const bare = { ...map, features: files('features', [feature('invoices')]) };
  assert.ok(buildE2EPrompt(bare, 'feature:invoices')!.includes('If the repo has no e2e runner, stop and ask the developer'));
});

test('e2e tab - a feature shows each file with the other features it checks, and its prompt', () => {
  const roster = buildE2ETabView(map, 'feature:roster')!;
  assert.equal(roster.kind, 'feature');
  assert.deepStrictEqual(roster.surface, { id: 'trainer', title: 'Trainer' });
  assert.deepStrictEqual(roster.tests, [{ file: 'e2e/trainer.spec.ts', checks: [{ id: 'payments', title: 'Payments' }], flows: [] }]);
  assert.deepStrictEqual(roster.features, []);
  assert.ok(roster.prompt.includes('feature:roster'));
  const invoices = buildE2ETabView(map, 'feature:invoices')!;
  assert.equal(invoices.e2e.gap, true);
  assert.deepStrictEqual(invoices.tests, []);
  assert.equal(buildE2ETabView(map, 'feature:nope'), null);
  assert.deepStrictEqual(Object.keys(buildE2EDashboard(map).gapPrompts), ['feature:invoices', 'module:admin']);
});

test('e2e tab - a surface or module lists its features, and only the files they list', () => {
  const billing = buildE2ETabView(map, 'module:billing')!;
  assert.equal(billing.kind, 'module');
  assert.equal(billing.surface, undefined);
  assert.deepStrictEqual(billing.features.map(f => [f.id, f.tests.length]), [['invoices', 0], ['payments', 1]]);
  assert.deepStrictEqual(billing.tests, [{ file: 'e2e/trainer.spec.ts', checks: [{ id: 'payments', title: 'Payments' }], flows: [] }], 'roster is not in billing');
  assert.equal(billing.e2e.line, '1 of 2 features have e2e tests');
  assert.ok(billing.prompt.includes('- Invoices (feature:invoices)'));

  const admin = buildE2ETabView(map, 'module:admin')!;
  assert.deepStrictEqual(admin.features, []);
  assert.equal(admin.e2e.gap, true);

  const trainer = buildE2ETabView(map, 'surface:trainer')!;
  assert.deepStrictEqual(trainer.features.map(f => f.id), ['invoices', 'payments', 'roster']);
  assert.deepStrictEqual(trainer.tests[0].checks.map(f => f.id), ['payments', 'roster']);
  assert.equal(buildE2ETabView(map, 'surface:nope'), null);
});

// Invoices has no tests of its own. The billing-run flow walks roster, then invoices.
const withFlow = (tests?: string[]): AppMap => ({
  ...map,
  flows: files('flows', [{ id: 'billing-run', title: 'Billing run', what: 'A trainer bills the month.', reach: 'Trainer app, then Billing.', steps: [{ feature: 'roster' }, { feature: 'invoices', optional: true }], ...(tests ? { tests } : {}) }]),
});

test('e2e prompt - a feature in a flow: suggests one test that walks the flow, listed in the flow file (D-25)', () => {
  const p = buildE2EPrompt(withFlow(), 'feature:invoices')!;
  assert.ok(p.includes('These features are steps of a flow. Prefer one test that walks the flow'));
  assert.ok(p.includes('- Billing run (flow:billing-run). Reach: Trainer app, then Billing.. Steps: 1. Roster, 2. Invoices (optional). Map file: .map/flows/billing-run.yaml'));
  assert.ok(p.includes('A test that walks a flow goes in `tests` of the flow file'));
  // A feature in no flow gets no flow suggestion.
  assert.ok(!buildE2EPrompt(withFlow(), 'feature:payments')!.includes('steps of a flow'));
});

test('e2e prompt - a flow: what to test is each step with no e2e tests; the proof names the flow', () => {
  const p = buildE2EPrompt(withFlow(), 'flow:billing-run')!;
  assert.ok(p.startsWith('Add e2e tests for flow:billing-run (Billing run) in atralice/gb.'));
  assert.ok(p.includes('- Invoices (feature:invoices)'));
  assert.ok(!p.includes('- Roster (feature:roster)'), 'roster has its own tests');
  assert.ok(p.includes('Flow to walk:'));
  assert.ok(p.includes('`map proof flow:billing-run`'));
  assert.equal(buildE2EPrompt(withFlow(), 'flow:nope'), null);
});

test('e2e prompt - flow tests count: their files are known tests, and a covered step is not a target', () => {
  const m = withFlow(['e2e/billing-run.spec.ts']);
  const p = buildE2EPrompt(m, 'module:billing')!;
  assert.ok(p.includes('The map lists these e2e tests: e2e/billing-run.spec.ts, e2e/trainer.spec.ts.'));
  assert.ok(p.includes("Every feature here already has e2e tests, its own or a flow's."), 'invoices is covered by the flow');
  assert.ok(buildE2EPrompt(m, 'feature:invoices')!.includes('  E2E tests of its flows: e2e/billing-run.spec.ts'));
});

test('e2e tab - a flow: its steps in order, its files, the flows that list them; a step covered by the flow is not a gap', () => {
  const m = withFlow(['e2e/billing-run.spec.ts']);
  const tab = buildE2ETabView(m, 'flow:billing-run')!;
  assert.equal(tab.kind, 'flow');
  assert.equal(tab.title, 'Billing run');
  assert.deepStrictEqual(tab.features.map(f => [f.id, f.tests]), [
    ['roster', ['e2e/trainer.spec.ts', 'e2e/billing-run.spec.ts']],
    ['invoices', ['e2e/billing-run.spec.ts']],
  ]);
  assert.deepStrictEqual(tab.tests, [
    { file: 'e2e/billing-run.spec.ts', checks: [{ id: 'roster', title: 'Roster' }, { id: 'invoices', title: 'Invoices' }], flows: [{ id: 'billing-run', title: 'Billing run' }] },
    { file: 'e2e/trainer.spec.ts', checks: [{ id: 'roster', title: 'Roster' }], flows: [] },
  ]);
  assert.equal(tab.e2e.covered, true);
  assert.equal(tab.e2e.line, '2 of 2 features have e2e tests');

  // Invoices is critical with no tests of its own: the flow test covers it, so it is not a gap anywhere.
  assert.equal(buildE2ETabView(m, 'feature:invoices')!.e2e.gap, false);
  assert.equal(buildE2ETabView(withFlow(), 'feature:invoices')!.e2e.gap, true, 'a flow with no tests covers nothing');
  assert.deepStrictEqual(buildE2EDashboard(m).gaps.map(g => g.subject), ['module:admin']);
  assert.equal(buildE2ETabView(m, 'flow:nope'), null);
});

test('e2e prompt and tab - a malformed tests field (not a list) lists no files and does not break the views', () => {
  const bad = (tests: unknown): AppMap => ({
    ...withFlow(),
    features: map.features.map(f => (f.data.id === 'invoices' ? { ...f, data: { ...f.data, tests: tests as string[] } } : f)),
    flows: withFlow().flows.map(f => ({ ...f, data: { ...f.data, tests: tests as string[] } })),
  });
  for (const tests of ['e2e/trainer.spec.ts', 7, { a: 1 }]) {
    const m = bad(tests);
    const flowPrompt = buildE2EPrompt(m, 'flow:billing-run')!;
    assert.ok(!flowPrompt.includes('E2E tests it lists now: e2e/trainer'), 'a string is not a list of files');
    assert.ok(buildE2EPrompt(m, 'feature:invoices')!.includes('- Invoices (feature:invoices)'));
    const d = buildE2EDashboard(m);
    assert.deepStrictEqual(d.flows.map(f => f.flowTests), [[]]);
    assert.deepStrictEqual(d.tests.find(t => t.file === 'e2e/trainer.spec.ts')!.flows, [], 'no substring match on a string');
    assert.deepStrictEqual(buildE2ETabView(m, 'flow:billing-run')!.tests.flatMap(t => t.flows), []);
  }
});
