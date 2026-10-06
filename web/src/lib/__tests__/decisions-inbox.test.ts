import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AppMap, Decision } from '@appmap/core';
import { testDb } from './pglite';
import { FakeGitHub, ownMap, pull } from './fake-github';
import { pendingDecisions } from '../db/inbox';
import { buildBranchInbox } from '../branch-inbox';
import { inboxOf, openPulls } from '../open-pulls';

const REPO = 'atralice/appmap';

const decision = (uid: string, id: string, over: Partial<Decision> = {}): Decision => ({
  uid,
  id,
  title: `Question ${id}`,
  question: { type: 'choice', instructions: 'Which one?', criteria: { a: 'Option A', b: 'Option B' } },
  scope: 'feature:decisions-page',
  proposed: { value: 'a', by: 'claude', at: '2026-10-04', why: 'A is simpler.' },
  ...over,
} as Decision);

/** This repo's map plus the decisions a branch adds. */
async function branchMap(...added: Decision[]): Promise<AppMap> {
  const map = await ownMap();
  return { ...map, decisions: [...map.decisions, ...added.map((d) => ({ file: `decisions/${d.uid}.yaml`, data: d }))] };
}

test('inbox - a branch is pending on the decisions it adds or changes that have no answer (D-21)', async () => {
  const map = await branchMap(
    decision('u-1', 'D-80-1'),
    decision('u-2', 'D-80-2', { answer: { value: 'b', by: 'antonio', at: '2026-10-05' } } as Partial<Decision>),
    decision('u-3', 'D-80-3'),
  );
  // u-3 is in the map but this branch did not change its file.
  const files = ['.map/decisions/u-1.yaml', '.map/decisions/u-2.yaml', 'web/src/lib/db/inbox.ts'];
  assert.deepEqual(pendingDecisions(map, files).map((d) => d.id), ['D-80-1']);
});

test('inbox - proposals from every open branch in one list, read live; an item resolves when it is answered or its branch closes', async () => {
  const first = await branchMap(decision('u-1', 'D-80-1'));
  const second = await branchMap(decision('u-2', 'D-81-1', { proposed: undefined }));
  const maps: Record<string, AppMap> = { sha10: first, sha11: second };
  const files = { 10: ['.map/decisions/u-1.yaml'], 11: ['.map/decisions/u-2.yaml'] };
  const pr10 = pull(10, { state: 'open', title: 'Decisions inbox', head: { ref: 'claude/80-inbox', sha: 'sha10' } });
  const pr11 = pull(11, { state: 'open', created_at: '2026-10-05T08:00:00Z', head: { ref: 'claude/81-strip', sha: 'sha11' } });
  const open = await openPulls(new FakeGitHub({ maps, files, pulls: [pr10, pr11] }), REPO);
  const items = inboxOf(open);
  assert.deepEqual(items.map((i) => [i.pr, i.decisionId, i.branch, i.assignee, i.since]), [
    // Waiting since the proposal date; an open question with no proposal, since its pull request opened.
    [10, 'D-80-1', 'claude/80-inbox', 'antonio', '2026-10-04T00:00:00.000Z'],
    [11, 'D-81-1', 'claude/81-strip', 'antonio', '2026-10-05T08:00:00.000Z'],
  ]);

  // The cards read the decision text from the map at the branch head, grouped by pull request.
  const inbox = buildBranchInbox(REPO, items, (sha) => maps[sha], Object.fromEntries(open.flatMap((p) => (p.title ? [[p.number, p.title]] : []))));
  assert.deepEqual(inbox.map((g) => [g.pr, g.title, g.url, g.decisions.map((d) => [d.id, d.title, d.proposed?.label])]), [
    [10, 'Decisions inbox', 'https://github.com/atralice/appmap/pull/10', [['D-80-1', 'Question D-80-1', 'Option A']]],
    [11, undefined, 'https://github.com/atralice/appmap/pull/11', [['D-81-1', 'Question D-81-1', undefined]]],
  ]);

  // The agent writes the answer on the branch (a new head), and the other branch closes: both items resolve.
  maps.sha10b = await branchMap(decision('u-1', 'D-80-1', { answer: { value: 'a', by: 'antonio', at: '2026-10-05' } } as Partial<Decision>));
  const later = await openPulls(new FakeGitHub({ maps, files, pulls: [{ ...pr10, head: { ...pr10.head, sha: 'sha10b' } }, { ...pr11, state: 'closed' }] }), REPO);
  assert.deepEqual(inboxOf(later), []);
});

test('inbox - nothing about open pull requests is stored', async () => {
  const db = await testDb();
  const { rows } = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'appmap' AND table_name = 'inbox_items'`);
  assert.deepEqual(rows, []);
});
