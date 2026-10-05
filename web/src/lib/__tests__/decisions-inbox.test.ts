import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AppMap, Decision } from '@appmap/core';
import { testDb } from './pglite';
import { FakeGitHub, ownMap, pull } from './fake-github';
import { repoId } from '../db/db';
import { handleWebhook } from '../db/sync';
import { inboxItems, pendingDecisions } from '../db/inbox';
import { rebuild } from '../db/rebuild';
import { buildBranchInbox } from '../branch-inbox';

const REPO = 'atralice/appmap';
const repository = { full_name: REPO, default_branch: 'main' };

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

test('inbox - proposals from every open branch in one list; an item resolves when it is answered or its branch closes', async () => {
  const db = await testDb();
  const first = await branchMap(decision('u-1', 'D-80-1'));
  const second = await branchMap(decision('u-2', 'D-81-1', { proposed: undefined }));
  const maps: Record<string, AppMap> = { sha10: first, sha11: second };
  const gh = new FakeGitHub({ maps, files: { 10: ['.map/decisions/u-1.yaml'], 11: ['.map/decisions/u-2.yaml'] } });
  const pr10 = pull(10, { state: 'open', head: { ref: 'claude/80-inbox', sha: 'sha10' } });
  const pr11 = pull(11, { state: 'open', created_at: '2026-10-05T08:00:00Z', head: { ref: 'claude/81-strip', sha: 'sha11' } });
  let n = 0;
  const send = (payload: any) => handleWebhook(db, gh, 'pull_request', `d${++n}`, { repository, ...payload });
  await send({ action: 'opened', pull_request: pr10 });
  await send({ action: 'opened', pull_request: pr11 });
  const id = await repoId(db, REPO);
  const items = await inboxItems(db, id);
  assert.deepEqual(items.map((i) => [i.pr, i.decisionId, i.branch, i.assignee, i.since]), [
    // Waiting since the proposal date; an open question with no proposal, since its pull request opened.
    [10, 'D-80-1', 'claude/80-inbox', 'antonio', '2026-10-04T00:00:00.000Z'],
    [11, 'D-81-1', 'claude/81-strip', 'antonio', '2026-10-05T08:00:00.000Z'],
  ]);

  // The cards read the decision text from the map at the branch head, grouped by pull request.
  const inbox = buildBranchInbox(REPO, items, (sha) => maps[sha], { 10: 'Decisions inbox' });
  assert.deepEqual(inbox.map((g) => [g.pr, g.title, g.url, g.decisions.map((d) => [d.id, d.title, d.proposed?.label])]), [
    [10, 'Decisions inbox', 'https://github.com/atralice/appmap/pull/10', [['D-80-1', 'Question D-80-1', 'Option A']]],
    [11, undefined, 'https://github.com/atralice/appmap/pull/11', [['D-81-1', 'Question D-81-1', undefined]]],
  ]);

  // The agent writes the answer on the branch: the item resolves.
  maps.sha10b = await branchMap(decision('u-1', 'D-80-1', { answer: { value: 'a', by: 'antonio', at: '2026-10-05' } } as Partial<Decision>));
  await send({ action: 'synchronize', pull_request: { ...pr10, head: { ...pr10.head, sha: 'sha10b' } } });
  // The other branch closes without a merge: its item resolves too.
  await send({ action: 'closed', pull_request: { ...pr11, state: 'closed', closed_at: '2026-10-05T09:00:00Z' } });
  assert.deepEqual(await inboxItems(db, id), []);
});

test('inbox - a rebuild gives the same open items', async () => {
  const maps: Record<string, AppMap> = { sha10: await branchMap(decision('u-1', 'D-80-1')) };
  const open = pull(10, { state: 'open', head: { ref: 'claude/80-inbox', sha: 'sha10' } });
  const merged = pull(9, { merged_at: '2026-10-03T00:00:00Z', closed_at: '2026-10-03T00:00:00Z', head: { ref: 'old', sha: 'sha10' } });
  const gh = new FakeGitHub({ maps, pulls: [open, merged], files: { 10: ['.map/decisions/u-1.yaml'], 9: ['.map/decisions/u-1.yaml'] } });
  const live = await testDb();
  await handleWebhook(live, gh, 'pull_request', 'd1', { repository, action: 'opened', pull_request: open });
  await handleWebhook(live, gh, 'pull_request', 'd2', { repository, action: 'closed', pull_request: merged });
  const rebuilt = await testDb();
  await rebuild(rebuilt, gh, [REPO]);
  assert.deepEqual(await inboxItems(rebuilt, await repoId(rebuilt, REPO)), await inboxItems(live, await repoId(live, REPO)));
  assert.equal((await inboxItems(rebuilt, await repoId(rebuilt, REPO))).length, 1);
});
