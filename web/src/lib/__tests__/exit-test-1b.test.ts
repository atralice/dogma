import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { gateLines, PROOF_START, SUMMARY_END, SUMMARY_START, type AppMap, type Decision } from '@appmap/core';
import { testDb } from './pglite';
import { FakeGitHub, ownMap, pull } from './fake-github';
import { repoId } from '../db/db';
import { changesSince, handleWebhook } from '../db/sync';
import { inboxItems } from '../db/inbox';
import { pullMetrics } from '../db/pulls';
import { rebuild } from '../db/rebuild';
import { recordTicketPick } from '../db/appmap-events';
import { recordUsage, checkUsage } from '../db/usage';
import { loadMeasureData } from '../db/measure-data';
import { buildBranchInbox } from '../branch-inbox';
import { buildNeedsYou, buildWhatChanged, parseChangeTexts } from '../dashboard';
import { buildDecisionsView } from '../glance';
import { afterReviewPrompt, answerComment, checkAnswer, parseAnswers } from '../answers';
import { buildMeasurement } from '../measurement';

// A rehearsal of the Phase 1b exit test (spec 5, "Exit test (AppMap)") on fakes of GitHub, with a real Postgres in the
// process. It checks that the parts fit together. It does not replace the test with Antonio on the deployed app:
// see docs/DOGFOOD.md, "Phase 1b exit test".

const REPO = 'atralice/appmap';
const repository = { full_name: REPO, default_branch: 'main' };
const BOT = 'appmap-dev[bot]';
const proposal: Decision = {
  uid: 'aaaaaaaa-0000-4000-8000-000000000001',
  id: 'D-91-1',
  title: 'Archived clients in search',
  question: { type: 'choice', instructions: 'Show archived clients in search?', criteria: { hide: 'Hide them.', show: 'Show them, marked.' } },
  scope: 'feature:decisions-page',
  proposed: { value: 'hide', by: 'claude', at: '2026-10-05', why: 'A shorter list.' },
  options: {
    hide: { gain: 'A short list.', cost: 'Old clients are hard to find.', when: 'Clients rarely come back.', example: 'Lucía is not in the list.', reverse: { cost: 'easy', why: 'A filter.' } },
    show: { gain: 'History is one search away.', cost: 'A longer list.', when: 'Clients come back.', example: 'Lucía (archived) is last.', reverse: { cost: 'easy', why: 'A filter.' } },
  },
};
const withDecision = async (d: Decision): Promise<AppMap> => {
  const map = await ownMap();
  return { ...map, decisions: [...map.decisions, { file: `decisions/${d.uid}.yaml`, data: d }] };
};

test('exit test 1b - 1. What changed: a merged PR with its plain summary, and a push outside the proof loop marked no proof attached', async () => {
  const db = await testDb();
  const merged = pull(201, { merged_at: '2026-10-05T10:00:00Z', closed_at: '2026-10-05T10:00:00Z', body: `${SUMMARY_START}\nCoaches can see archived clients.\n${SUMMARY_END}\n${PROOF_START}` });
  const gh = new FakeGitHub({
    files: { 201: ['web/src/lib/tickets.ts'] },
    commits: [{ sha: 'abc1234aaaa', at: '2026-10-05T11:00:00Z', author: 'atralice', files: ['web/src/lib/tickets.ts'] }],
  });
  await handleWebhook(db, gh, 'pull_request', 'd1', { repository, action: 'closed', pull_request: merged });
  await handleWebhook(db, gh, 'push', 'd2', { repository, ref: 'refs/heads/main', after: 'abc1234aaaa', commits: [{ id: 'abc1234aaaa', timestamp: '2026-10-05T11:00:00Z', author: { username: 'atralice' }, modified: ['web/src/lib/tickets.ts'] }] });
  const since = new Date('2026-10-04T00:00:00Z');
  const changes = await changesSince(db, await repoId(db, REPO), since);
  const texts = parseChangeTexts(changes, { c0: { messageHeadline: 'Quick fix on main', message: 'Quick fix on main' }, c1: { title: 'Archived clients', body: merged.body } });
  const view = buildWhatChanged(await ownMap(), changes, texts, REPO, since, true);
  const items = view.groups.find((g) => g.title === 'Ticket Prompt')!.items;
  assert.deepEqual(items.map((i) => [i.kind, i.proof, i.summary ?? i.message]), [
    ['commit', false, 'Quick fix on main'],
    ['pr', true, 'Coaches can see archived clients.'],
  ]);
});

test('exit test 1b - 2. Needs you: a branch proposal shows as a decision card, Antonio decides it in the app, and the answer ends up in git with his name', async () => {
  const db = await testDb();
  const branch = pull(202, { state: 'open', head: { ref: 'claude/91-search', sha: 'h1' } });
  const maps: Record<string, AppMap> = { h1: await withDecision(proposal) };
  const gh = new FakeGitHub({ maps, files: { 202: [`.map/decisions/${proposal.uid}.yaml`] } });
  await handleWebhook(db, gh, 'pull_request', 'd1', { repository, action: 'opened', pull_request: branch });
  const id = await repoId(db, REPO);

  // The inbox, with no branch opened: a card with both options and their tradeoffs.
  const inbox = buildBranchInbox(REPO, await inboxItems(db, id), (sha) => maps[sha]);
  const needs = buildNeedsYou('antonio', inbox, buildDecisionsView(await ownMap()).all, [], 'antonio');
  const card = needs.branches[0].decisions[0];
  assert.equal(card.id, 'D-91-1');
  assert.deepEqual(card.options.map((o) => [o.value, o.card?.gain]), [['hide', 'A short list.'], ['show', 'History is one search away.']]);

  // He answers in AppMap: AppMap posts a review comment, and reads it back from GitHub.
  const answer = checkAnswer(proposal, 'antonio', { value: 'show', why: 'Clients come back after a break.' }, '2026-10-06');
  assert.ok(!('error' in answer));
  const review = { body: answerComment(answer as any, proposal, 'Antonio Tralice'), user: { login: BOT, type: 'Bot' } };
  const posted = parseAnswers([review], BOT);
  const after = buildBranchInbox(REPO, await inboxItems(db, id), (sha) => maps[sha], {}, { 202: posted });
  // It leaves his list, and comes back to him as the developer: send to your agent.
  const dev = buildNeedsYou('antonio', after, [], [], 'antonio');
  assert.equal(dev.branches.length, 0);
  assert.deepEqual(dev.handoffs[0].lines, ['Antonio Tralice answered D-91-1']);
  assert.ok(dev.handoffs[0].prompt.includes('answer: { value: "show", by: antonio, at: "2026-10-06", why: "Clients come back after a break."'));
  // The gate stays red until the agent writes the answer into the decision file.
  assert.equal(gateLines(maps.h1).length, 1);

  // The agent writes it on the branch (the after-review prompt), and pushes.
  const answered: Decision = { ...proposal, answer: { value: 'show', by: 'antonio', at: '2026-10-06', why: 'Clients come back after a break.', recorded_by: 'claude' } };
  maps.h2 = await withDecision(answered);
  await handleWebhook(db, gh, 'pull_request', 'd2', { repository, action: 'synchronize', pull_request: { ...branch, head: { ...branch.head, sha: 'h2' } } });
  assert.deepEqual(await inboxItems(db, id), []);
  assert.deepEqual(gateLines(maps.h2), []);
  assert.equal(maps.h2.decisions.at(-1)!.data.answer!.by, 'antonio');
  assert.ok(afterReviewPrompt(REPO, 202, 'claude/91-search', posted).includes('Do not merge.'));
});

test('exit test 1b - 3. Data is collected: after two weeks of picks, sessions and merges, the measurement page shows numbers', async () => {
  const db = await testDb();
  const id = await repoId(db, REPO);
  const day = (n: number, h = 9) => new Date(Date.UTC(2026, 9, 1 + n, h));
  for (let n = 0; n < 15; n++) {
    const ticket = 300 + n;
    await recordTicketPick(db, id, 'atralice', [{ number: ticket, important: n % 3 === 0 }], day(n, 8));
    for (const [kind, h, tokens] of [['session-start', 9, null], ['session-end', 11, 50_000 + n]] as const) {
      await recordUsage(db, id, checkUsage({ kind, repo: REPO, session: `${n}`.padStart(8, '0'), at: day(n, h).toISOString(), ticket, tokens }, day(n, h)) as any);
    }
    await handleWebhook(db, new FakeGitHub({ firstCommits: { [ticket]: day(n, 10).toISOString() } }), 'pull_request', `m${n}`, {
      repository,
      action: 'closed',
      pull_request: pull(ticket, { created_at: day(n, 11).toISOString(), merged_at: day(n, 15).toISOString(), closed_at: day(n, 15).toISOString(), body: `Closes #${ticket}` }),
    });
  }
  const m = buildMeasurement(await loadMeasureData(db, id, 0), day(15, 12));
  assert.equal(m.collecting, null);
  const week = m.weeks.find((w) => w.throughput > 0)!;
  assert.ok(week.ticketToMerge.total !== null && week.tokensPerMergedChange !== null);
  assert.equal(m.parallel.agents.length, 15);
});

test('exit test 1b - 4. Rebuild drill: the database is deleted and rebuilt; nothing decided is lost, and the PR metrics match', async () => {
  const db = await testDb();
  const merged = pull(210, { merged_at: '2026-10-05T10:00:00Z', closed_at: '2026-10-05T10:00:00Z', body: `Closes #91\n${PROOF_START}` });
  const open = pull(211, { state: 'open', head: { ref: 'claude/91-x', sha: 'h1' } });
  const maps: Record<string, AppMap> = { h1: await withDecision(proposal) };
  const gh = new FakeGitHub({ maps, pulls: [merged, open], files: { 211: [`.map/decisions/${proposal.uid}.yaml`] }, reviews: { 210: [{ id: 1, state: 'APPROVED', user: { login: 'atralice' }, submitted_at: '2026-10-05T09:00:00Z' }] } });
  for (const [i, p] of [merged, open].entries()) await handleWebhook(db, gh, 'pull_request', `d${i}`, { repository, action: p.state === 'open' ? 'opened' : 'closed', pull_request: p });
  await handleWebhook(db, gh, 'pull_request_review', 'd9', { repository, action: 'submitted', pull_request: merged, review: gh.data.reviews![210][0] });
  const id = await repoId(db, REPO);
  const before = { metrics: await pullMetrics(db, id), inbox: await inboxItems(db, id) };

  await rebuild(db, gh, [REPO]);
  const after = await repoId(db, REPO);
  assert.deepEqual(await pullMetrics(db, after), before.metrics);
  assert.deepEqual(await inboxItems(db, after), before.inbox);
  // Answers live in git (the decision files) and on GitHub (AppMap's review comments): the database has no copy to lose.
  const columns = (await db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'appmap'`)).rows.map((r) => r.column_name);
  assert.ok(!columns.some((c) => /answer|value|why/.test(c)));
});
