import { test } from 'node:test';
import assert from 'node:assert';
import type { AppMap, Feature } from '@appmap/core';
import { buildE2EDashboard, buildE2ETabView } from '../e2e-dashboard';

const feature = (id: string, extra: Partial<Feature> = {}): Feature => ({ id, surface: 'trainer', title: id[0].toUpperCase() + id.slice(1), what: `What is ${id}`, reach: 'Open it', entry: [`src/${id}`], ...extra });
const files = <T extends { id: string }>(dir: string, items: T[]) => items.map(data => ({ file: `${dir}/${data.id}.yaml`, data }));
const mark = (subject: string) => ({ subject, decides: 'stakeholder' as const, by: 'agos', at: '2026-10-05' });

// Payments and roster share one test file. Invoices has none and is critical. Admin is a critical module with no features.
const map: AppMap = {
  config: { schema_version: 5, name: 'TestApp', people: [{ id: 'agos', name: 'Agos' }] },
  surfaces: files('surfaces', [{ id: 'trainer', title: 'Trainer', what: 'Trainers' }]),
  features: files('features', [
    feature('payments', { modules: ['billing'], tests: ['e2e/trainer.spec.ts'] }),
    feature('roster', { tests: ['e2e/trainer.spec.ts', 'e2e/roster.spec.ts'] }),
    feature('invoices', { modules: ['billing'] }),
    feature('notes'),
    feature('old', { deprecated: true, tests: ['e2e/old.spec.ts'] }),
  ]),
  modules: files('modules', [
    { id: 'billing', title: 'Billing', paths: ['src/billing/**'] },
    { id: 'admin', title: 'Admin', paths: ['src/admin/**'] },
  ]),
  flows: [],
  decisions: [],
  control: { stakeholder: 'agos', critical: [mark('feature:invoices'), mark('module:billing'), mark('module:admin')] },
  tools: {},
  raw: [],
  errors: [],
};

test('e2e dashboard - totals, gaps, coverage by surface and module, files and features', () => {
  const d = buildE2EDashboard(map);
  assert.equal(d.features, 4, 'a deprecated feature does not count');
  assert.equal(d.covered, 2);
  assert.equal(d.tests.length, 2);
  assert.deepStrictEqual(d.gaps, [
    { subject: 'feature:invoices', title: 'Invoices' },
    { subject: 'module:admin', title: 'Admin' },
  ]);
  assert.deepStrictEqual(d.surfaces, [{ id: 'trainer', title: 'Trainer', features: 4, covered: 2, critical: false }]);
  assert.deepStrictEqual(d.modules, [
    { id: 'billing', title: 'Billing', features: 2, covered: 1, critical: true },
    { id: 'admin', title: 'Admin', features: 0, covered: 0, critical: true },
  ]);
  assert.deepStrictEqual(d.tests, [
    { file: 'e2e/roster.spec.ts', features: [{ id: 'roster', title: 'Roster' }], flows: [] },
    { file: 'e2e/trainer.spec.ts', features: [{ id: 'payments', title: 'Payments' }, { id: 'roster', title: 'Roster' }], flows: [] },
  ]);
  // Critical with none first, then the rest with none, then the covered ones; by title in each group.
  // Payments is critical only through module billing: not its own gap.
  assert.deepStrictEqual(d.featureRows.map(f => [f.id, f.critical, f.viaModules, f.tests.length]), [
    ['invoices', true, [], 0],
    ['notes', false, [], 0],
    ['payments', false, ['billing'], 1],
    ['roster', false, [], 2],
  ]);
});

test('e2e dashboard - a gap needs its own mark; a hidden part is never a gap', () => {
  // The surface is critical (notes inherits it), and the deprecated feature old is marked too.
  const marked: AppMap = { ...map, control: { stakeholder: 'agos', critical: [mark('surface:trainer'), mark('feature:old')] } };
  const d = buildE2EDashboard(marked);
  assert.deepStrictEqual(d.gaps, [], 'the surface has covered features, and old is deprecated');
  const notes = d.featureRows.find(f => f.id === 'notes')!;
  assert.equal(notes.critical, true, 'critical through its surface');
  assert.equal(notes.gap, false, 'not a gap of its own: the table and its tab agree');
  assert.equal(buildE2ETabView(marked, 'feature:notes')!.e2e.gap, false);
  assert.equal(buildE2ETabView(marked, 'feature:old'), null);
});

test('e2e dashboard - flows: coverage by flow; a flow test covers each step and is listed with its flow (D-25)', () => {
  const withFlow: AppMap = {
    ...map,
    flows: files('flows', [
      { id: 'month-end', title: 'Month end', what: 'Bill and take notes.', steps: [{ feature: 'invoices' }, { feature: 'notes' }, { feature: 'old' }], tests: ['e2e/month-end.spec.ts'] },
      { id: 'quiet', title: 'Quiet', what: 'No tests.', steps: [{ feature: 'notes' }] },
    ]),
  };
  const d = buildE2EDashboard(withFlow);
  assert.equal(d.covered, 4, 'invoices and notes are covered through the flow');
  assert.deepStrictEqual(d.flows, [
    { id: 'month-end', title: 'Month end', features: 2, covered: 2, critical: false, flowTests: ['e2e/month-end.spec.ts'] },
    { id: 'quiet', title: 'Quiet', features: 1, covered: 1, critical: false, flowTests: [] },
  ]);
  assert.deepStrictEqual(d.tests.find(t => t.file === 'e2e/month-end.spec.ts'), {
    file: 'e2e/month-end.spec.ts',
    features: [{ id: 'invoices', title: 'Invoices' }, { id: 'notes', title: 'Notes' }],
    flows: [{ id: 'month-end', title: 'Month end' }],
  });
  assert.deepStrictEqual(d.gaps.map(g => g.subject), ['module:admin'], 'invoices is no longer a gap');
  assert.deepStrictEqual(d.modules.find(z => z.id === 'billing'), { id: 'billing', title: 'Billing', features: 2, covered: 2, critical: true });
});
