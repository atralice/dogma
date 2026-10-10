import { describe, test } from 'node:test';
import assert from 'node:assert';
import type { AppMap, Decision, Feature, Module } from '@appmap/core';
import { isBranchName, orderBranches, resolveBranch, summarizeChecks, summarizeReviews } from '../branch-view';
import { branchDiff, diffMaps } from '../map-diff';

const file = <T>(data: T) => ({ file: 'x.yaml', data });
const feature = (id: string, extra: Partial<Feature> = {}): Feature => ({ id, surface: 's', title: `F ${id}`, what: 'w', reach: 'r', entry: ['e'], modules: ['web'], ...extra });
const module = (id: string, paths = [`${id}/**`]): Module => ({ id, title: `Z ${id}`, paths });
const decision = (n: number, extra: Partial<Decision> = {}): Decision => ({
  uid: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  id: `D-${n}`,
  title: `Decision ${n}`,
  question: { type: 'noul', instructions: `Is ${n} on?` },
  scope: 'global',
  ...extra,
});
const makeMap = (partial: Partial<AppMap> = {}): AppMap => ({
  config: { schema_version: 5, name: 'T', github: 'o/r', people: [{ id: 'agos', name: 'Agos', role: 'Payments' }] },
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

describe('diffMaps', () => {
  test('sorts features into added, changed, deprecated and removed, and lists the modules they touch', () => {
    const base = makeMap({
      features: [feature('same'), feature('edit'), feature('old'), feature('gone', { modules: ['cli'] })].map(file),
      modules: [module('web'), module('cli'), module('core'), module('docs')].map(file),
    });
    const head = makeMap({
      features: [feature('same'), feature('edit', { what: 'new words' }), feature('old', { deprecated: true, modules: ['core'] }), feature('new', { modules: ['payments'] })].map(file),
      modules: [module('web'), module('cli'), module('core'), module('docs', ['documentation/**']), module('payments')].map(file),
    });
    const diff = diffMaps(base, head);
    assert.deepEqual(diff.features.added.map(f => f.id), ['new']);
    assert.deepEqual(diff.features.changed.map(f => f.id), ['edit']);
    assert.deepEqual(diff.features.deprecated.map(f => f.id), ['old']);
    assert.deepEqual(diff.features.removed.map(f => f.id), ['gone']);
    assert.deepEqual(diff.modulesTouched.map(z => z.id), ['core', 'docs', 'payments', 'web']);
    assert.equal(diff.modulesTouched.find(z => z.id === 'payments')?.title, 'Z payments');
  });

  test('key order in YAML is not a change', () => {
    const f = feature('a');
    const reordered = Object.fromEntries(Object.entries(f).reverse()) as unknown as Feature;
    const diff = diffMaps(makeMap({ features: [file(f)] }), makeMap({ features: [file(reordered)] }));
    assert.deepEqual(diff.features, { added: [], changed: [], deprecated: [], removed: [] });
    assert.deepEqual(diff.modulesTouched, []);
  });

  test('pending decisions are the ones the branch adds or changes without an answer', () => {
    const answered = { value: 'yes', by: 'agos', at: '2026-10-03' };
    const base = makeMap({ decisions: [decision(1), decision(2), decision(3)].map(file) });
    const head = makeMap({
      decisions: [
        decision(1), // open on main too: not from this branch
        decision(2, { title: 'Renamed' }), // changed, still open
        decision(3, { answer: answered }), // answered on the branch
        decision(4, { assignee: 'agos' }), // new and open
      ].map(file),
    });
    assert.deepEqual(
      diffMaps(base, head).pendingDecisions.map(d => [d.id, d.assignee]),
      [['D-2', undefined], ['D-4', 'Agos']]
    );
  });
});

test('branchDiff: an old branch whose map cannot load is not compared, and does not throw', () => {
  const main = makeMap({ surfaces: [file({ id: 's', title: 'S', what: 'w' })], features: [file(feature('a'))] });
  // A v3 map: its decisions have no `question`, which made the diff throw and broke every page of the branch.
  const v3 = makeMap({ config: { schema_version: 3, name: 'T', github: 'o/r' }, decisions: [file({ id: 'D-1', title: 'Old' } as unknown as Decision)] });
  const none = makeMap({ errors: [{ file: 'appmap.yaml', error: 'file not found', fatal: true }] });
  assert.equal(branchDiff(main, v3), undefined);
  assert.equal(branchDiff(main, none), undefined);
  assert.deepEqual(branchDiff(main, main)?.features.added, []);
});

describe('orderBranches', () => {
  test('the default branch first, then branches with an open pull request (newest first), then the rest by name', () => {
    const pulls = [
      { number: 7, title: 'Old', url: 'u7', head: 'feat/old' },
      { number: 9, title: 'New', url: 'u9', head: 'feat/new' },
    ];
    const order = orderBranches(['zeta', 'feat/old', 'main', 'alpha', 'feat/new', 'main'], pulls, 'main');
    assert.deepEqual(order.map(b => b.name), ['main', 'feat/new', 'feat/old', 'alpha', 'zeta']);
    assert.deepEqual(order[1].pr, { number: 9, title: 'New', url: 'u9' });
    assert.equal(order[3].pr, undefined);
  });
});

describe('resolveBranch', () => {
  const shas: Record<string, string> = { main: 'm1', 'feat/x': 'x1', preview: 'p1' };
  const lookup = async (b: string) => shas[b] ?? null;

  test('the picked branch wins over the deploy branch', async () => {
    assert.deepEqual(await resolveBranch(['feat/x', 'preview'], 'main', lookup), { branch: 'feat/x', sha: 'x1' });
  });
  test('picking the default branch goes back to it, even on a preview deploy', async () => {
    assert.deepEqual(await resolveBranch(['main', 'preview'], 'main', lookup), { branch: 'main', sha: 'm1' });
  });
  test('a picked name that is not a branch name is never looked up', async () => {
    const asked: string[] = [];
    const result = await resolveBranch(['../../user', 'preview'], 'main', async b => (asked.push(b), shas[b] ?? null));
    assert.deepEqual(result, { branch: 'preview', sha: 'p1' });
    assert.deepEqual(asked, ['preview']);
  });
  test('a picked branch that was deleted falls back', async () => {
    assert.deepEqual(await resolveBranch(['merged', 'preview'], 'main', lookup), { branch: 'preview', sha: 'p1' });
    assert.deepEqual(await resolveBranch(['merged', undefined], 'main', lookup), { branch: 'main', sha: 'm1' });
  });
});

test('isBranchName accepts git branch names and rejects path tricks', () => {
  for (const ok of ['main', 'feat/x', 'claude/map-any-branch-c6ae4c', 'v1.2', 'a_b-c']) assert.ok(isBranchName(ok), ok);
  for (const bad of ['', '..', 'a/../b', '../user', '/a', 'a/', '.a', 'a.', 'a//b', 'a b', 'a:b', 'a?b', 'a\\b', 'x.lock', 'a@{1}', 'a/.b']) assert.ok(!isBranchName(bad), bad);
});

describe('pull request status', () => {
  test('checks: not completed is pending, failures and cancels fail, the rest pass', () => {
    assert.deepEqual(
      summarizeChecks([
        { status: 'completed', conclusion: 'success' },
        { status: 'completed', conclusion: 'skipped' },
        { status: 'completed', conclusion: 'failure' },
        { status: 'completed', conclusion: 'cancelled' },
        { status: 'in_progress', conclusion: null },
      ]),
      { passed: 2, failed: 2, pending: 1 }
    );
  });
  test('reviews: the latest approving or blocking review of each reviewer counts', () => {
    const r = (login: string, state: string) => ({ user: { login }, state });
    assert.deepEqual(
      summarizeReviews([r('agos', 'CHANGES_REQUESTED'), r('agos', 'COMMENTED'), r('agos', 'APPROVED'), r('toni', 'APPROVED'), r('toni', 'DISMISSED'), r('bo', 'CHANGES_REQUESTED'), { user: null, state: 'APPROVED' }]),
      { approved: ['agos'], changesRequested: ['bo'] }
    );
  });
});
