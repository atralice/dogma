import { test } from 'node:test';
import assert from 'node:assert';
import type { AppMap, Feature } from '@appmap/core';
import { buildE2EPrompt } from '../e2e-prompt';
import { buildE2EDashboard, buildFeatureE2EView } from '../e2e-dashboard';

const feature = (id: string, extra: Partial<Feature> = {}): Feature => ({ id, surface: 'trainer', title: id[0].toUpperCase() + id.slice(1), what: `Trainers use ${id}.`, reach: `Trainer app, then ${id}.`, entry: [`src/${id}`], ...extra });
const files = <T extends { id: string }>(dir: string, items: T[]) => items.map(data => ({ file: `${dir}/${data.id}.yaml`, data }));
const mark = (subject: string) => ({ subject, decides: 'stakeholder' as const, by: 'agos', at: '2026-10-05' });

const map: AppMap = {
  config: { schema_version: 4, name: 'bloc', github: 'atralice/gb', people: [{ id: 'agos', name: 'Agos' }] },
  surfaces: files('surfaces', [{ id: 'trainer', title: 'Trainer', what: 'Trainers' }]),
  features: files('features', [
    feature('payments', { zones: ['billing'], tests: ['e2e/trainer.spec.ts'] }),
    feature('roster', { tests: ['e2e/trainer.spec.ts'] }),
    feature('invoices', { zones: ['billing'] }),
  ]),
  zones: files('zones', [
    { id: 'billing', title: 'Billing', paths: ['src/billing/**'] },
    { id: 'admin', title: 'Admin', paths: ['src/admin/**'] },
  ]),
  decisions: [],
  control: { stakeholder: 'agos', critical: [mark('feature:invoices'), mark('zone:admin')] },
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

test('e2e prompt - a zone lists only its features with no e2e tests; a zone with no features asks for the feature first', () => {
  const zone = buildE2EPrompt(map, 'zone:billing')!;
  assert.ok(zone.includes('- Invoices (feature:invoices)'));
  assert.ok(!zone.includes('- Payments (feature:payments)'), 'payments already lists tests');
  assert.ok(zone.includes('`map proof feature:invoices`'));
  assert.ok(buildE2EPrompt(map, 'zone:admin')!.includes('No feature in the map uses zone:admin'));
  assert.equal(buildE2EPrompt(map, 'feature:nope'), null);
});

test('e2e prompt - with no e2e tests in the map, the agent asks before it adds a runner', () => {
  const bare = { ...map, features: files('features', [feature('invoices')]) };
  assert.ok(buildE2EPrompt(bare, 'feature:invoices')!.includes('If the repo has no e2e runner, stop and ask the developer'));
});

test('e2e tab - a feature shows each file with the other features it checks, and its prompt', () => {
  const roster = buildFeatureE2EView(map, 'roster')!;
  assert.deepStrictEqual(roster.tests, [{ file: 'e2e/trainer.spec.ts', alsoChecks: [{ id: 'payments', title: 'Payments' }] }]);
  assert.ok(roster.prompt.includes('feature:roster'));
  const invoices = buildFeatureE2EView(map, 'invoices')!;
  assert.equal(invoices.e2e.gap, true);
  assert.deepStrictEqual(invoices.tests, []);
  assert.equal(buildFeatureE2EView(map, 'nope'), null);
  assert.deepStrictEqual(Object.keys(buildE2EDashboard(map).gapPrompts), ['feature:invoices', 'zone:admin']);
});
