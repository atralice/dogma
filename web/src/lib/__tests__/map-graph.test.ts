import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AppMap } from '@appmap/core';
import { buildMapGraph, relatedKeys, NODE_HEIGHT } from '../map-graph';

const file = <T,>(data: T) => ({ file: 'x.yaml', data });

/** Two surfaces, three features (one deprecated), three zones; billing is kept by the stakeholder. */
const map: AppMap = {
  config: { schema_version: 4, name: 'bloc', people: [{ id: 'agos', name: 'Agos' }, { id: 'antonio', name: 'Antonio' }] },
  surfaces: [
    file({ id: 'trainer', title: 'Trainer', what: 'For trainers.', reach: 'Sign in as a trainer.' }),
    file({ id: 'athlete', title: 'Athlete', what: 'For athletes.' }),
  ],
  features: [
    file({ id: 'payments', surface: 'trainer', title: 'Payments', what: 'Fees.', reach: 'Trainer app, then Payments.', entry: ['src/pay'], zones: ['billing', 'db'] }),
    file({ id: 'roster', surface: 'trainer', title: 'Roster', what: 'Athletes.', reach: 'Trainer app.', entry: ['src/roster'], zones: ['db'], owners: ['antonio'] }),
    file({ id: 'day', surface: 'athlete', title: 'Workout day', what: 'Log sets.', reach: 'Athlete app.', entry: ['src/day'], zones: ['workouts'] }),
    file({ id: 'old', surface: 'athlete', title: 'Old export', what: 'Going away.', deprecated: true, zones: ['db'] }),
  ],
  zones: [
    file({ id: 'db', title: 'Database', paths: ['prisma/**'] }),
    file({ id: 'billing', title: 'Billing', paths: ['src/lib/billing/**'] }),
    file({ id: 'workouts', title: 'Workouts', paths: ['src/lib/workouts/**'] }),
  ],
  decisions: [
    file({ id: 'grace', what: 'Five days of grace.', why: 'Agos said so.', who: 'agos', when: '2026-10-05', scope: 'zone:billing' }),
    file({ id: 'reps', what: 'Reps vary per set.', who: 'agos', when: '2026-10-05', scope: 'global' }),
  ],
  control: {
    developer: 'antonio',
    stakeholder: 'agos',
    critical: [{ subject: 'zone:billing', decides: 'stakeholder', by: 'agos', recorded_by: 'antonio', at: '2026-10-05' }],
  },
  tools: {},
  raw: [],
  errors: [],
};

const graph = buildMapGraph(map);
const node = (key: string) => graph.nodes.find((n) => n.key === key)!;

test('map graph - lanes hold present surfaces, features grouped by surface, and zones', () => {
  assert.deepEqual(
    graph.nodes.map((n) => n.key),
    ['surface:athlete', 'surface:trainer', 'feature:day', 'feature:payments', 'feature:roster', 'zone:workouts', 'zone:billing', 'zone:db'],
  );
  assert.deepEqual(graph.lanes.map((l) => l.label), ['Surfaces · 2', 'Features · 3', 'Zones · 3']);
});

test('map graph - each surface sits beside its features, and nodes in a lane never overlap', () => {
  const mid = (key: string) => node(key).y + NODE_HEIGHT / 2;
  assert.equal(mid('surface:athlete'), mid('feature:day'));
  assert.equal(mid('surface:trainer'), (mid('feature:payments') + mid('feature:roster')) / 2);
  for (const kind of ['surface', 'feature', 'zone']) {
    const ys = graph.nodes.filter((n) => n.kind === kind).map((n) => n.y).sort((a, b) => a - b);
    ys.slice(1).forEach((y, i) => assert.ok(y - ys[i] >= NODE_HEIGHT, `${kind} nodes overlap`));
  }
  assert.ok(graph.nodes.every((n) => n.x + n.width <= graph.width && n.y + NODE_HEIGHT <= graph.height));
});

test('map graph - edges link surfaces to features and features to zones, skipping deprecated parts', () => {
  assert.deepEqual(
    graph.edges.map((e) => `${e.from}>${e.to}`).sort(),
    [
      'feature:day>zone:workouts',
      'feature:payments>zone:billing',
      'feature:payments>zone:db',
      'feature:roster>zone:db',
      'surface:athlete>feature:day',
      'surface:trainer>feature:payments',
      'surface:trainer>feature:roster',
    ],
  );
});

test('map graph - critical marks, inherited control and decisions per node', () => {
  assert.equal(node('zone:billing').critical, true);
  assert.equal(node('feature:payments').critical, true);
  assert.equal(node('feature:roster').critical, false);
  const payments = node('feature:payments').detail;
  assert.equal(payments.control.line, 'Critical. Agos (stakeholder) decides. Stop and ask the developer before you change it.');
  assert.deepEqual(payments.control.marks.map((m) => m.attribution), ['by Agos on 2026-10-05, recorded by Antonio']);
  assert.deepEqual(payments.decisions.map((d) => d.id), ['grace']);
  assert.deepEqual(node('feature:roster').detail.owners, ['Antonio']);
  assert.equal(node('zone:db').detail.href, '/z/db');
  assert.deepEqual(graph.summary.critical, [{ key: 'zone:billing', title: 'Billing', decides: 'Agos (stakeholder)' }]);
  assert.deepEqual(graph.summary.globalDecisions.map((d) => d.id), ['reps']);
});

test('map graph - the selected node and its path', () => {
  const sorted = (key: string) => [...relatedKeys(graph, key)].sort();
  assert.deepEqual(sorted('feature:payments'), ['feature:payments', 'surface:trainer', 'zone:billing', 'zone:db']);
  assert.deepEqual(sorted('surface:trainer'), ['feature:payments', 'feature:roster', 'surface:trainer', 'zone:billing', 'zone:db']);
  assert.deepEqual(sorted('zone:db'), ['feature:payments', 'feature:roster', 'surface:trainer', 'zone:db']);
});
