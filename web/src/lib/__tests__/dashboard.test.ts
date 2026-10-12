import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { SUMMARY_END, SUMMARY_START, summaryTemplate } from '@appmap/core';
import { testDb } from './pglite';
import { ownMap } from './fake-github';
import { repoId } from '../db/db';
import { recordVisit } from '../db/visits';
import { buildNeedsYou, buildWhatChanged, changeTextQuery, extractSummary, parseChangeTexts } from '../dashboard';
import type { ChangeRef } from '../db/sync';
import type { DecisionView } from '../glance';

test('dashboard - the plain summary comes from the PR description, not from the template', () => {
  assert.equal(extractSummary(`Closes #1\n${SUMMARY_START}\n## Plain summary\n\nYou can now see X.\n${SUMMARY_END}\nmore`), 'You can now see X.');
  assert.equal(extractSummary(summaryTemplate()), null);
  assert.equal(extractSummary('no markers'), null);
  // A description that names the markers in its text: only the block on its own lines counts.
  assert.equal(extractSummary(`It adds \`${SUMMARY_START}\` blocks.\n${SUMMARY_START}\nReal summary.\n${SUMMARY_END}`), 'Real summary.');
  assert.equal(extractSummary(null), null);
});

const changes: ChangeRef[] = [
  { kind: 'commit', ref: 'abc1234def', at: '2026-10-05T10:00:00Z', author: 'atralice', proof: false, summary: false, subjects: ['module:docs'] },
  { kind: 'pr', ref: '12', at: '2026-10-05T09:00:00Z', author: 'atralice', proof: true, summary: true, subjects: ['feature:ticket-prompt', 'feature:decisions-page', 'module:web'] },
  { kind: 'pr', ref: '11', at: '2026-10-04T09:00:00Z', author: 'atralice', proof: false, summary: false, subjects: ['feature:ticket-prompt'] },
];

test('dashboard - What changed groups the changes by feature; a change outside the proof loop shows its commit message', async () => {
  const map = await ownMap();
  const texts = parseChangeTexts(changes, {
    c0: { messageHeadline: 'Fix a typo', message: 'Fix a typo\n\nPushed straight to main.' },
    c1: { title: 'Ticket prompt: important', body: `${SUMMARY_START}\nYou can mark a ticket as important.\n${SUMMARY_END}` },
  });
  const view = buildWhatChanged(map, changes, texts, 'atralice/appmap', new Date('2026-10-04T00:00:00Z'), true);
  assert.equal(view.count, 3);
  assert.deepEqual(view.groups.map((g) => [g.title, g.items.map((i) => i.ref)]), [
    ['Decisions Page', ['12']],
    ['Ticket Prompt', ['12', '11']],
    ['Other changes', ['abc1234def']],
  ]);
  const [pr12, pr11] = view.groups[1].items;
  assert.equal(pr12.summary, 'You can mark a ticket as important.');
  assert.equal(pr12.title, 'Ticket prompt: important');
  // No text from GitHub: the number stands in, and there is no summary.
  assert.deepEqual([pr11.title, pr11.summary, pr11.proof], ['Pull request #11', null, false]);
  const commit = view.groups[2].items[0];
  assert.deepEqual([commit.title, commit.message, commit.summary, commit.url], ['Fix a typo', 'Fix a typo\n\nPushed straight to main.', null, 'https://github.com/atralice/appmap/commit/abc1234def']);
});

test('dashboard - who approved: the stakeholder by her answers, else the reviewers, else who merged (#134)', async () => {
  const map = await ownMap();
  // PR 12 opened on 2026-10-07 and merged on 2026-10-09; D-145-4 was answered on 2026-10-08, while it was open.
  const prs = [{ ...changes[1], at: '2026-10-09T09:00:00Z' }, changes[2]];
  // D-145-4 is answered by Antonio, the stakeholder of AppMap's own map.
  const texts = parseChangeTexts(prs, {
    c0: { title: 'Flows', body: '', createdAt: '2026-10-07T10:00:00Z', mergedBy: { login: 'someone' }, files: { nodes: [{ path: '.map/decisions/3cdce818-9821-4fa7-9930-de8fe866369b.yaml' }, { path: 'web/x.ts' }] } },
    c1: { title: 'Other', body: '', mergedBy: { login: 'atralice' }, files: { nodes: [{ path: 'web/x.ts' }] } },
  });
  assert.deepEqual(texts['pr:12'].decisions, ['3cdce818-9821-4fa7-9930-de8fe866369b']);
  const items = buildWhatChanged(map, prs, texts, 'atralice/appmap', new Date('2026-10-04T00:00:00Z'), true).groups.flatMap((g) => g.items);
  const pr12 = items.find((i) => i.ref === '12')!;
  const pr11 = items.find((i) => i.ref === '11')!;
  assert.deepEqual(pr12.stakeholder, { name: 'Antonio Tralice', at: '2026-10-08' });
  assert.equal(pr11.stakeholder, undefined);
  assert.equal(pr11.mergedBy, 'Antonio Tralice', 'a GitHub login reads as the person in the map');
  // PR 11 closes no ticket: nothing is flagged as not in the ticket (#141).
  assert.deepEqual(pr11.unasked, []);
  // PR 13 closes a ticket about the ticket prompt and also changes core: core is not in the ticket (#141).
  const pr13: ChangeRef = { ...changes[1], ref: '13', subjects: ['feature:ticket-prompt', 'module:web-tickets', 'module:core'] };
  const issue = (body: string, repo = 'atralice/appmap') => ({ body, repository: { nameWithOwner: repo } });
  const groomed = '## Map parts\nfeature:ticket-prompt';
  const t13 = parseChangeTexts([pr13], { c0: { title: 'Prompt fix', body: '', closingIssuesReferences: { nodes: [issue(groomed), issue('## Map parts\nmodule:core', 'other/repo')] } } }, 'atralice/appmap');
  const [item13] = buildWhatChanged(map, [pr13], t13, 'atralice/appmap', new Date('2026-10-04T00:00:00Z'), true).groups[0].items;
  assert.deepEqual(item13.unasked, ['Core library'], 'the ticket of another repo does not ask for core');
  // A ticket that is not groomed sets no limit: a guess is only a hint (D-141-1).
  const guessed = parseChangeTexts([pr13], { c0: { title: 'x', body: '', closingIssuesReferences: { nodes: [issue('Ticket Prompt is slow')] } } }, 'atralice/appmap');
  assert.deepEqual(buildWhatChanged(map, [pr13], guessed, 'atralice/appmap', new Date('2026-10-04T00:00:00Z'), true).groups[0].items[0].unasked, []);
  // An answer given after the merge, or before the pull request opened, is not its approval.
  const late = buildWhatChanged(map, [{ ...changes[1], at: '2026-10-07T12:00:00Z' }], texts, 'atralice/appmap', new Date('2026-10-04T00:00:00Z'), true);
  assert.equal(late.groups[0].items[0].stakeholder, undefined);
});

test('dashboard - one GraphQL query reads every change text', () => {
  const q = changeTextQuery(changes);
  assert.match(q, /c0: object\(oid: "abc1234def"\) \{ \.\.\. on Commit \{ messageHeadline message \} \}/);
  assert.match(q, /c1: pullRequest\(number: 12\) \{ title body createdAt mergedBy \{ login \} files\(first: 100\) \{ nodes \{ path \} \} closingIssuesReferences\(first: 10\) \{ nodes \{ body repository \{ nameWithOwner \} \} \} \}/);
  // A sha is hex only: nothing else reaches the query.
  assert.match(changeTextQuery([{ ...changes[0], ref: 'ab") { x }' }]), /oid: "ab"/);
});

const view = (uid: string, assignee: string, state: DecisionView['state'] = 'proposed'): DecisionView =>
  ({ uid, id: uid, title: uid, question: '', options: [], state, scope: 'global', scopeTitle: 'Whole app', assignee: { id: assignee, name: assignee } }) as DecisionView;

test('dashboard - Needs you counts the decisions and approvals that wait on this person', () => {
  const needs = buildNeedsYou(
    'antonio',
    [{ pr: 9, branch: 'b', url: 'u', decisions: [{ ...view('D-9-1', 'antonio'), since: 's' }, { ...view('D-9-2', 'agos'), since: 's' }] }],
    [view('D-30', 'antonio', 'open'), view('D-31', 'antonio', 'answered'), view('D-32', 'agos', 'open')],
    [{ kind: 'review', ref: '#9', label: 'x', url: 'u', since: 's' }, { kind: 'decision', ref: 'D-9-1', label: 'on #9', url: 'u', since: 's' }],
  );
  assert.equal(needs.count, 3);
  assert.deepEqual(needs.branches[0].decisions.map((d) => d.id), ['D-9-1']);
  assert.deepEqual(needs.main.map((d) => d.id), ['D-30']);
  assert.deepEqual(needs.reviews.map((r) => r.ref), ['#9']);
  assert.equal(buildNeedsYou(undefined, null, [view('D-30', 'antonio', 'open')], []).count, 0);
  // On a branch view the branch's map has D-9-1 too: it shows once, from the inbox.
  const onBranch = buildNeedsYou('antonio', [{ pr: 9, branch: 'b', url: 'u', decisions: [{ ...view('D-9-1', 'antonio'), since: 's' }] }], [view('D-9-1', 'antonio')], []);
  assert.deepEqual([onBranch.count, onBranch.main.length], [1, 0]);
  assert.deepEqual(needs.handoffs, []);
});

test('dashboard - an answer posted in AppMap leaves the list of the person and goes to the developer: send to your agent', () => {
  const posted = { ...view('D-9-1', 'agos'), since: 's', posted: { name: 'Agos', at: '2026-10-05', label: 'Show them' } };
  const inbox = [{ pr: 9, branch: 'b', url: 'u', decisions: [posted], afterReview: 'PROMPT' }];
  assert.equal(buildNeedsYou('agos', inbox, [], [], 'antonio').count, 0);
  const dev = buildNeedsYou('antonio', inbox, [], [], 'antonio');
  assert.deepEqual(dev.handoffs, [{ pr: 9, url: 'u', branch: 'b', prompt: 'PROMPT', lines: ['Agos answered D-9-1'] }]);
  assert.equal(dev.count, 1);
});

test('dashboard - the last visit: a reload is the same visit; a later visit starts from the one before', async () => {
  const db = await testDb();
  const repo = await repoId(db, 'atralice/appmap');
  const t = (h: number) => new Date(Date.UTC(2026, 9, 5, h));
  assert.equal(await recordVisit(db, 'Atralice', repo, 'dashboard', t(8)), null);
  // Ten minutes later: the same visit, still the first.
  assert.equal(await recordVisit(db, 'atralice', repo, 'dashboard', new Date(t(8).getTime() + 10 * 60_000)), null);
  // The next morning: what changed since 8:10 yesterday.
  assert.deepEqual(await recordVisit(db, 'atralice', repo, 'dashboard', t(32)), new Date(t(8).getTime() + 10 * 60_000));
  assert.deepEqual(await recordVisit(db, 'atralice', repo, 'dashboard', new Date(t(32).getTime() + 5 * 60_000)), new Date(t(8).getTime() + 10 * 60_000));
  assert.deepEqual((await db.query('SELECT login FROM appmap.users')).rows, [{ login: 'atralice' }]);
});
