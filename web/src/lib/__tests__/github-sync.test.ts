import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createHmac } from 'crypto';
import { PROOF_START } from '@appmap/core';
import { testDb } from './pglite';
import { FakeGitHub, pull } from './fake-github';
import { repoId } from '../db/db';
import { rebuild } from '../db/rebuild';
import { changesSince, changeSubjects, handleWebhook, verifySignature } from '../db/sync';
import { inFlightOf, openPulls } from '../open-pulls';
import { ownMap } from './fake-github';

const REPO = 'atralice/appmap';
const repository = { full_name: 'atralice/appmap', default_branch: 'main' };
const merged = pull(5, { merged_at: '2026-10-04T12:00:00Z', closed_at: '2026-10-04T12:00:00Z', body: `Closes #79\n${PROOF_START}` });
const open = pull(6, { state: 'open', head: { ref: 'claude/80-inbox', sha: 'sha6' } });

const github = () =>
  new FakeGitHub({
    pulls: [merged, open],
    files: { 5: ['web/src/lib/db/client.ts'], 6: ['web/src/lib/tickets.ts'] },
    reviews: { 5: [{ id: 51, state: 'APPROVED', user: { login: 'atralice' }, submitted_at: '2026-10-04T11:00:00Z' }] },
    commits: [
      { sha: 'm5', at: '2026-10-04T12:00:00Z', author: 'atralice', files: ['web/src/lib/db/client.ts'], pr: 5 },
      { sha: 'h1', at: '2026-10-04T13:00:00Z', author: 'atralice', files: ['.github/workflows/ui.yml', 'docs/DOGFOOD.md'] },
    ],
  });

test('sync - the webhook signature is the HMAC of the body with the secret', () => {
  const body = '{"zen":"Keep it logically awesome."}';
  const sig = `sha256=${createHmac('sha256', 's3').update(body).digest('hex')}`;
  assert.equal(verifySignature('s3', body, sig), true);
  assert.equal(verifySignature('s3', `${body} `, sig), false);
  assert.equal(verifySignature('other', body, sig), false);
  assert.equal(verifySignature('s3', body, null), false);
  assert.equal(verifySignature('s3', body, 'sha1=abc'), false);
});

test('sync - files map to the modules, features and surfaces they touch', async () => {
  const map = await ownMap();
  assert.deepEqual(changeSubjects(map, ['web/src/lib/db/client.ts']), ['feature:database', 'module:web-db', 'surface:mission-control']);
  assert.deepEqual(changeSubjects(map, ['unmapped/file.txt']), []);
});

/** The webhooks GitHub sends for the same history the fake has, with the result of each. */
async function deliver(db: Awaited<ReturnType<typeof testDb>>, gh: FakeGitHub) {
  let n = 0;
  const results: string[] = [];
  const send = async (event: string, payload: any) => results.push(await handleWebhook(db, gh, event, `d${++n}`, { repository, sender: { login: 'atralice' }, ...payload }));
  await send('pull_request', { action: 'opened', pull_request: { ...merged, state: 'open', merged_at: null, closed_at: null } });
  await send('pull_request_review', { action: 'submitted', pull_request: merged, review: gh.data.reviews![5][0] });
  await send('pull_request', { action: 'closed', pull_request: merged });
  const commit = (sha: string) => {
    const c = gh.data.commits!.find((x) => x.sha === sha)!;
    return { id: c.sha, timestamp: c.at, author: { username: c.author }, added: [], removed: [], modified: c.files };
  };
  await send('push', { ref: 'refs/heads/main', after: 'm5', commits: [commit('m5')] });
  await send('push', { ref: 'refs/heads/main', after: 'h1', commits: [commit('h1')] });
  await send('push', { ref: 'refs/heads/claude/80-inbox', after: 'sha6', commits: [{ id: 'sha6', timestamp: '2026-10-04T14:00:00Z', modified: ['web/src/lib/tickets.ts'] }] });
  await send('pull_request', { action: 'opened', pull_request: open });
  await send('issues', { action: 'closed', issue: { number: 79, updated_at: '2026-10-04T12:00:01Z' } });
  return results;
}

test('sync - only finished work is indexed: a closed PR and pushes to main; a commit with no PR has no proof', async () => {
  const db = await testDb();
  const gh = github();
  const results = await deliver(db, gh);
  const id = await repoId(db, REPO);
  // Opened PRs, reviews, branch pushes and issues are ignored: open work is read live.
  assert.deepEqual(results, ['ignored', 'ignored', 'indexed', 'indexed', 'indexed', 'ignored', 'ignored', 'ignored']);

  const changes = await changesSince(db, id, new Date('2026-10-01'));
  assert.deepEqual(changes.map((c) => [c.kind, c.ref, c.proof, c.subjects]), [
    ['commit', 'h1', false, ['module:ci', 'module:docs']],
    ['pr', '5', true, ['feature:database', 'module:web-db', 'surface:mission-control']],
  ]);
  // Who approved each pull request, for What changed; a commit outside the proof loop has no approver.
  assert.deepEqual(changes.map((c) => c.approvers), [undefined, ['atralice']]);
  // Only the default branch counts: the push to a pull request branch added no commit.
  assert.deepEqual((await db.query('SELECT sha, pr FROM appmap.commits ORDER BY sha')).rows, [{ sha: 'h1', pr: null }, { sha: 'm5', pr: 5 }]);
  // The open PR #6 is not stored; the merged one has its review, read when it closed.
  assert.deepEqual((await db.query('SELECT number, state FROM appmap.pull_requests')).rows, [{ number: 5, state: 'merged' }]);
  assert.deepEqual((await db.query('SELECT pr, state FROM appmap.reviews')).rows, [{ pr: 5, state: 'approved' }]);
  // Each indexed delivery is in the event log, as IDs and times; a delivery GitHub sends again counts once.
  const kinds = (await db.query<{ kind: string }>('SELECT kind FROM appmap.events ORDER BY id')).rows.map((r) => r.kind);
  assert.deepEqual(kinds, ['pull_request.closed', 'push', 'push']);
  assert.equal(await handleWebhook(db, gh, 'pull_request', 'd3', { repository, action: 'closed', pull_request: merged }), 'duplicate');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM appmap.events')).rows[0].n, 3);
});

test('sync - a merged pull request links its commits, whichever webhook comes first (#150)', async () => {
  // GitHub does not know yet which pull request brought b1 and m7: the push alone would mark them "no proof attached".
  const pr7 = pull(7, { merged_at: '2026-10-07T12:00:00Z', closed_at: '2026-10-07T12:00:00Z', merge_commit_sha: 'm7', body: PROOF_START });
  const commits = [
    { sha: 'b1', at: '2026-10-07T10:00:00Z', author: 'atralice', files: ['web/src/lib/db/client.ts'] },
    { sha: 'm7', at: '2026-10-07T12:00:00Z', author: 'atralice', files: ['web/src/lib/db/client.ts'] },
  ];
  const push = { ref: 'refs/heads/main', after: 'm7', commits: commits.map((c) => ({ id: c.sha, timestamp: c.at, author: { username: c.author }, modified: c.files })) };
  const closed = { action: 'closed', pull_request: pr7 };
  for (const order of [['push', 'pull_request'], ['pull_request', 'push']]) {
    const db = await testDb();
    const gh = new FakeGitHub({ pulls: [pr7], files: { 7: ['web/src/lib/db/client.ts'] }, commits, prCommits: { 7: ['b1'] } });
    for (const event of order) await handleWebhook(db, gh, event, `${event}-7`, { repository, ...(event === 'push' ? push : closed) });
    const changes = await changesSince(db, await repoId(db, REPO), new Date('2026-10-01'));
    assert.deepEqual(changes.map((c) => [c.kind, c.ref]), [['pr', '7']], order.join(' then '));
  }
});

test('sync - in flight is derived live from open pull requests that touch the modules of a feature (D-3)', async () => {
  const open = await openPulls(github(), REPO);
  // #6 changes the Tickets page: the Ticket Prompt feature directly, and every feature in module web-tickets through its module.
  assert.deepEqual(inFlightOf(open, { id: 'ticket-prompt', modules: ['web-tickets'] }), [{ number: 6, draft: false, direct: true }]);
  assert.deepEqual(inFlightOf(open, { id: 'database', modules: ['web-tickets'] }), [{ number: 6, draft: false, direct: false }]);
  assert.deepEqual(inFlightOf(open, { id: 'map-check', modules: ['cli', 'core'] }), []);
  // When #6 merges, GitHub no longer lists it as open: the feature is no longer in flight.
  const after = await openPulls(new FakeGitHub({ pulls: [merged, { ...pull(6), merged_at: '2026-10-05T00:00:00Z' }] }), REPO);
  assert.deepEqual(inFlightOf(after, { id: 'ticket-prompt', modules: ['web-tickets'] }), []);
});

test('sync - a rebuild gives the same index as the webhooks did', async () => {
  const live = await testDb();
  const gh = github();
  await deliver(live, gh);
  const rebuilt = await testDb();
  await rebuild(rebuilt, gh, [REPO]);
  for (const table of ['pull_requests', 'pr_subjects', 'commits', 'commit_subjects', 'reviews']) {
    const rows = async (db: typeof live) => (await db.query(`SELECT * FROM appmap.${table} ORDER BY 2, 3`)).rows.map(({ repo_id, ...r }) => r);
    assert.deepEqual(await rows(rebuilt), await rows(live), table);
  }
});

test('sync - a delivery that fails to index is indexed when GitHub sends it again', async () => {
  const db = await testDb();
  const gh = github();
  const failing = Object.assign(Object.create(Object.getPrototypeOf(gh)), gh, { pullFiles: async () => { throw new Error('GitHub 502'); } });
  const payload = { repository, action: 'closed', pull_request: merged };
  await assert.rejects(handleWebhook(db, failing, 'pull_request', 'same-id', payload), /502/);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM appmap.events')).rows[0].n, 0);
  // The redelivery has the same delivery id: it indexes now.
  assert.equal(await handleWebhook(db, gh, 'pull_request', 'same-id', payload), 'indexed');
  assert.deepEqual((await db.query('SELECT pr FROM appmap.pr_subjects WHERE pr = 5 LIMIT 1')).rows, [{ pr: 5 }]);
  assert.equal(await handleWebhook(db, gh, 'pull_request', 'same-id', payload), 'duplicate');
});
