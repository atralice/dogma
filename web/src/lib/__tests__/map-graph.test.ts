import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AppMap, Decision } from '@appmap/core';
import { buildMapGraph, buildMapGraphs, relatedKeys, NODE_HEIGHT } from '../map-graph';

const file = <T,>(data: T) => ({ file: 'x.yaml', data });
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const dq = (n: number, scope: string, extra: Partial<Decision> = {}): Decision => ({
  uid: uid(n),
  id: `D-${n}`,
  title: `Decision ${n}`,
  question: { type: 'noul', instructions: `Is ${n} on?` },
  scope,
  ...extra,
});

/** Two surfaces, three features (one deprecated), three modules; billing is kept by the stakeholder. */
const map: AppMap = {
  config: {
    schema_version: 5,
    name: 'bloc',
    people: [{ id: 'agos', name: 'Agos' }, { id: 'antonio', name: 'Antonio' }],
    apps: [{ id: 'web', title: 'Web app' }, { id: 'mobile', title: 'Mobile app' }],
    audiences: [{ id: 'trainer', title: 'Trainers' }, { id: 'athlete', title: 'Athletes' }],
  },
  surfaces: [
    file({ id: 'trainer', title: 'Trainer', what: 'For trainers.', reach: 'Sign in as a trainer.', appears_in: ['web'], audiences: ['trainer'] }),
    file({ id: 'athlete', title: 'Athlete', what: 'For athletes.', appears_in: ['mobile'] }),
  ],
  features: [
    file({ id: 'payments', surface: 'trainer', title: 'Payments', what: 'Fees.', reach: 'Trainer app, then Payments.', entry: ['src/pay'], modules: ['billing', 'db'] }),
    file({ id: 'roster', surface: 'trainer', title: 'Roster', what: 'Athletes.', reach: 'Trainer app.', entry: ['src/roster'], modules: ['db'], owners: ['antonio'], appears_in: ['web', 'mobile'], audiences: ['trainer', 'athlete'] }),
    file({ id: 'day', surface: 'athlete', title: 'Workout day', what: 'Log sets.', reach: 'Athlete app.', entry: ['src/day'], modules: ['workouts'] }),
    file({ id: 'old', surface: 'athlete', title: 'Old export', what: 'Going away.', deprecated: true, modules: ['db'] }),
  ],
  modules: [
    file({ id: 'db', title: 'Database', paths: ['prisma/**'] }),
    file({ id: 'billing', title: 'Billing', paths: ['src/lib/billing/**'] }),
    file({ id: 'workouts', title: 'Workouts', paths: ['src/lib/workouts/**'] }),
  ],
  flows: [],
  decisions: [
    file(dq(2, 'module:billing', { supersedes: uid(1), answer: { value: 'yes', by: 'agos', at: '2026-10-05' } })),
    file(dq(3, 'global', { answer: { value: 'yes', by: 'agos', at: '2026-10-05' } })),
    file(dq(1, 'module:billing', { answer: { value: 'no', by: 'agos', at: '2026-09-01' } })),
    file(dq(4, 'module:billing', { supersedes: uid(2), answer: { value: 'yes', by: 'agos', at: '2026-10-06' } })),
  ],
  control: {
    developer: 'antonio',
    stakeholder: 'agos',
    critical: [{ subject: 'module:billing', decides: 'stakeholder', by: 'agos', recorded_by: 'antonio', at: '2026-10-05' }],
  },
  tools: {},
  raw: [],
  errors: [],
};

const graph = buildMapGraph(map);
const node = (key: string) => graph.nodes.find((n) => n.key === key)!;

test('map graph - lanes hold present surfaces, features grouped by surface, and modules', () => {
  assert.deepEqual(
    graph.nodes.map((n) => n.key),
    ['surface:athlete', 'surface:trainer', 'feature:day', 'feature:payments', 'feature:roster', 'module:workouts', 'module:billing', 'module:db'],
  );
  assert.deepEqual(graph.lanes.map((l) => l.label), ['Surfaces · 2', 'Features · 3', 'Modules · 3']);
});

test('map graph - each surface sits beside its features, and nodes in a lane never overlap', () => {
  const mid = (key: string) => node(key).y + NODE_HEIGHT / 2;
  assert.equal(mid('surface:athlete'), mid('feature:day'));
  assert.equal(mid('surface:trainer'), (mid('feature:payments') + mid('feature:roster')) / 2);
  for (const kind of ['surface', 'feature', 'module']) {
    const ys = graph.nodes.filter((n) => n.kind === kind).map((n) => n.y).sort((a, b) => a - b);
    ys.slice(1).forEach((y, i) => assert.ok(y - ys[i] >= NODE_HEIGHT, `${kind} nodes overlap`));
  }
  assert.ok(graph.nodes.every((n) => n.x + n.width <= graph.width && n.y + NODE_HEIGHT <= graph.height));
});

test('map graph - edges link surfaces to features and features to modules, skipping deprecated parts', () => {
  assert.deepEqual(
    graph.edges.map((e) => `${e.from}>${e.to}`).sort(),
    [
      'feature:day>module:workouts',
      'feature:payments>module:billing',
      'feature:payments>module:db',
      'feature:roster>module:db',
      'surface:athlete>feature:day',
      'surface:trainer>feature:payments',
      'surface:trainer>feature:roster',
    ],
  );
});

test('map graph - critical marks, inherited control and decisions per node', () => {
  assert.equal(node('module:billing').critical, true);
  assert.equal(node('feature:payments').critical, true);
  assert.deepEqual(node('feature:payments').viaModules, ['billing'], 'critical only through its module');
  assert.equal(node('feature:roster').critical, false);
  const payments = node('feature:payments').detail;
  assert.equal(payments.control.line, 'Critical. Agos (stakeholder) decides. Do not stop: record each call that you make here as a proposal for them. On an important ticket, stop and ask the developer.');
  assert.deepEqual(payments.control.marks.map((m) => m.attribution), ['by Agos on 2026-10-05, recorded by Antonio']);
  assert.deepEqual(payments.decisions.map((d) => d.id), ['D-4'], 'only the head of the chain');
  assert.deepEqual(node('feature:roster').detail.owners.map((o) => o.name), ['Antonio']);
  assert.equal(node('module:db').detail.href, '/m/db');
  assert.deepEqual(graph.summary.critical, [{ key: 'module:billing', title: 'Billing', decides: 'Agos (stakeholder)' }]);
  assert.deepEqual(graph.summary.globalDecisions.map((d) => d.id), ['D-3']);
  assert.equal(payments.e2e!.line, 'No e2e tests');
  assert.equal(node('module:billing').detail.e2e!.gap, true, 'critical, with no e2e tests');
  assert.deepEqual(graph.summary.e2e.gaps, [{ subject: 'module:billing', title: 'Billing' }]);
});

test('map graph - the selected node and its path', () => {
  const sorted = (key: string) => [...relatedKeys(graph, key)].sort();
  assert.deepEqual(sorted('feature:payments'), ['feature:payments', 'module:billing', 'module:db', 'surface:trainer']);
  assert.deepEqual(sorted('surface:trainer'), ['feature:payments', 'feature:roster', 'module:billing', 'module:db', 'surface:trainer']);
  assert.deepEqual(sorted('module:db'), ['feature:payments', 'feature:roster', 'module:db', 'surface:trainer']);
});

test('map graph - the app view groups features by where they appear; a feature can sit in two apps', () => {
  const g = buildMapGraph(map, 'apps');
  assert.deepEqual(g.lanes[0].label, 'Apps · 2');
  const groups = g.nodes.filter((n) => n.group === 'app').map((n) => [n.key, n.title, n.meta]);
  assert.deepEqual(groups, [['app:web', 'Web app', '2 features.'], ['app:mobile', 'Mobile app', '2 features.']]);
  assert.deepEqual(g.nodes.filter((n) => n.kind === 'feature').map((n) => n.id), ['payments', 'roster', 'day']);
  const into = (key: string) => g.edges.filter((e) => e.to === key).map((e) => e.from).sort();
  assert.deepEqual(into('feature:roster'), ['app:mobile', 'app:web']);
  assert.deepEqual([...relatedKeys(g, 'app:mobile')].sort(), ['app:mobile', 'feature:day', 'feature:roster', 'module:db', 'module:workouts']);
});

test('map graph - the roles view (audiences) puts features with no audience under "Not set"', () => {
  const g = buildMapGraph(map, 'roles');
  const groups = g.nodes.filter((n) => n.group === 'role');
  assert.deepEqual(groups.map((n) => n.key), ['role:trainer', 'role:athlete', 'role:not-set']);
  assert.deepEqual(g.edges.filter((e) => e.from === 'role:not-set').map((e) => e.to), ['feature:day']);
  assert.equal(groups[0].detail.control.line, '1 of 2 features are critical.');
  assert.deepEqual(g.summary.critical.map((c) => c.key), ['module:billing']);
});

/** The same map with a flow that crosses both surfaces, in an order that is not by title. */
const withFlows: AppMap = {
  ...map,
  flows: [
    file({ id: 'first-week', title: 'First week', what: 'A new athlete trains.', steps: [{ feature: 'roster' }, { feature: 'day' }, { feature: 'old' }, { feature: 'payments', optional: true }] }),
    file({ id: 'gone', title: 'Gone', what: 'Removed.', steps: [{ feature: 'day' }], deprecated: true }),
  ],
};

test('map graph - the flows view groups features in step order, and links each flow to its page', () => {
  const g = buildMapGraph(withFlows, 'flows');
  assert.equal(g.lanes[0].label, 'Flows · 1');
  const flow = g.nodes.find((n) => n.key === 'flow:first-week')!;
  assert.equal(flow.group, 'flow');
  assert.equal(flow.detail.href, '/fl/first-week');
  assert.match(flow.detail.what!, /^A new athlete trains\. 3 features\.$/);
  // Step order (roster, day, payments), not by title; the deprecated feature is not a step.
  assert.deepEqual(g.edges.filter((e) => e.from === 'flow:first-week').map((e) => e.to), ['feature:roster', 'feature:day', 'feature:payments']);
  assert.equal(g.summary.flows, 1);
});

test('map graph - the flows view puts features in no flow under "In no flow"; a map with no flows has only that group', () => {
  const only = { ...withFlows, flows: [file({ id: 'f', title: 'F', what: 'x', steps: [{ feature: 'day' }] })] };
  const g = buildMapGraph(only, 'flows');
  const rest = g.nodes.find((n) => n.key === 'flow:not-set')!;
  assert.equal(rest.title, 'In no flow');
  assert.equal(rest.detail.href, '', 'the rest group has no page');
  assert.deepEqual(buildMapGraph(map, 'flows').nodes.filter((n) => n.group).map((n) => n.key), ['flow:not-set']);
});

test('map graph - a feature knows its flows (with the step), roles and apps; roles link to a page', () => {
  const { views, details } = buildMapGraphs(withFlows);
  assert.deepEqual(Object.keys(views), ['surfaces', 'flows', 'roles', 'apps']);
  assert.deepEqual(details['feature:day'].groupings, {
    flows: [{ id: 'first-week', title: 'First week', step: 2, steps: 3, optional: false }],
    roles: [],
    apps: [{ id: 'mobile', title: 'Mobile app' }],
  });
  assert.deepEqual(details['feature:payments'].groupings!.flows[0], { id: 'first-week', title: 'First week', step: 3, steps: 3, optional: true });
  assert.equal(views.roles.nodes.find((n) => n.key === 'role:trainer')!.detail.href, '/ro/trainer');
  assert.equal(views.apps.nodes.find((n) => n.key === 'app:web')!.detail.href, '', 'apps have no page');
});
