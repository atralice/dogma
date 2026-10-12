import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { agentsPerDay, buildMeasurement, mergedTickets, median, split, stepsAndModels, weekOf, type MeasureData } from '../measurement';
import { testDb } from './pglite';
import { repoId } from '../db/db';
import { loadMeasureData } from '../db/measure-data';
import { recordTicketPick, recordStepIn } from '../db/appmap-events';
import { upsertPull } from '../db/pulls';

const now = new Date('2026-10-30T12:00:00Z');
const data = (over: Partial<MeasureData> = {}): MeasureData => ({
  pulls: [
    // Ticket 1: picked 09:00, first commit 10:00, PR 12:00, first review 14:00, merged 15:00.
    { number: 10, state: 'merged', createdAt: '2026-10-27T12:00:00Z', mergedAt: '2026-10-27T15:00:00Z', firstCommitAt: '2026-10-27T10:00:00Z', closes: [1], headRef: 'claude/1-x' },
    // Tickets 2 and 3 in one PR, sent back once.
    { number: 11, state: 'merged', createdAt: '2026-10-28T12:00:00Z', mergedAt: '2026-10-29T12:00:00Z', firstCommitAt: '2026-10-28T08:00:00Z', closes: [2, 3], headRef: 'claude/2-y' },
    { number: 12, state: 'merged', createdAt: '2026-10-29T12:00:00Z', mergedAt: '2026-10-29T13:00:00Z', firstCommitAt: null, closes: [], headRef: 'revert-10-claude/1-x' },
    { number: 13, state: 'open', createdAt: '2026-10-29T12:00:00Z', mergedAt: null, firstCommitAt: null, closes: [4], headRef: 'claude/4-z' },
  ],
  reviews: [
    { pr: 10, state: 'approved', actor: 'atralice', at: '2026-10-27T14:00:00Z' },
    // AppMap's own review comment (an answer posted from the app) is not a review by a person.
    { pr: 11, state: 'commented', actor: 'appmap-dev[bot]', at: '2026-10-28T12:30:00Z' },
    { pr: 11, state: 'changes_requested', actor: 'atralice', at: '2026-10-28T20:00:00Z' },
  ],
  picks: [
    { ticket: 1, at: '2026-10-27T09:00:00Z', count: 1, important: true },
    { ticket: 2, at: '2026-10-28T07:00:00Z', count: 2, important: false },
    { ticket: 3, at: '2026-10-28T07:00:00Z', count: 2, important: false },
  ],
  stepIns: [{ ticket: 2, at: '2026-10-28T09:00:00Z' }, { ticket: 2, at: '2026-10-28T10:00:00Z' }, { ticket: 99, at: '2026-10-28T10:00:00Z' }],
  sessions: [
    { session: 'a', kind: 'session-start', at: '2026-10-28T08:00:00Z', ticket: 2, tokens: null },
    { session: 'a', kind: 'session-end', at: '2026-10-28T11:00:00Z', ticket: 2, tokens: 1000 },
    { session: 'b', kind: 'session-start', at: '2026-10-28T09:00:00Z', ticket: 3, tokens: null },
    { session: 'b', kind: 'stop', at: '2026-10-28T10:00:00Z', ticket: 3, tokens: 500 },
    { session: 'c', kind: 'session-start', at: '2026-10-28T12:00:00Z', ticket: 3, tokens: null },
  ],
  firstEventAt: '2026-10-01T00:00:00Z',
  refusedOptions: 2,
  ...over,
});

test('measure - weeks start on Monday; the median of an even list is the mean of the middle two', () => {
  assert.equal(weekOf('2026-10-29T23:00:00Z'), '2026-10-26');
  assert.equal(weekOf('2026-10-26T00:00:00Z'), '2026-10-26');
  assert.equal(median([3, null, 1, 4, 2]), 2.5);
  assert.equal(median([]), null);
});

test('measure - ticket to merge is split from the pick to the merge; bot reviews do not count', () => {
  const tickets = mergedTickets(data());
  assert.deepEqual(tickets.map((t) => [t.ticket, t.pr, t.firstReviewAt]), [[1, 10, '2026-10-27T14:00:00Z'], [2, 11, '2026-10-28T20:00:00Z'], [3, 11, '2026-10-28T20:00:00Z']]);
  assert.deepEqual(split(tickets.slice(0, 1)), { waitingToStart: 1, agentWorking: 2, waitingForReview: 2, reviewing: 1, total: 6, prOpenToMerge: 3 });
});

test('measure - the weekly view: throughput, step-ins per ticket, rework, first-pass rate, tokens per merged change', () => {
  const m = buildMeasurement(data(), now);
  assert.equal(m.collecting, null);
  assert.equal(m.weeks.length, 8);
  const w = m.weeks.at(-1)!;
  assert.equal(w.week, '2026-10-26');
  assert.equal(w.throughput, 3);
  // Two step-ins on ticket 2, none on 1 and 3; ticket 99 was not merged.
  assert.equal(w.stepInsPerTicket, 2 / 3);
  assert.deepEqual(w.rework, { changesRequested: 1, reverts: 1 });
  // #10 and #12 had no change requested; #11 did.
  assert.equal(w.firstPassRate, 2 / 3);
  // Ticket 2: 1000 tokens; ticket 3: 500 (session c has no total yet).
  assert.equal(w.tokensPerMergedChange, 750);
  assert.equal(m.weeks[0].throughput, 0);
  assert.equal(m.refusedOptions, 2);
});

test('measure - agents in parallel: the most sessions at once each day; by kind of run', () => {
  assert.deepEqual(agentsPerDay(data().sessions), [{ at: '2026-10-28T00:00:00Z', value: 2 }]);
  const m = buildMeasurement(data(), now);
  assert.deepEqual(m.parallel.mergedTickets, [{ at: '2026-10-27T00:00:00Z', value: 1 }, { at: '2026-10-29T00:00:00Z', value: 2 }]);
  assert.deepEqual(m.parallel.waitingHours, [{ at: '2026-10-27T00:00:00Z', value: 2 }, { at: '2026-10-28T00:00:00Z', value: 8 }]);
  assert.deepEqual(m.byKind, [
    { kind: 'Single-ticket runs', tickets: 1, ticketToMerge: 6 },
    { kind: 'Multi-ticket runs', tickets: 2, ticketToMerge: 29 },
    { kind: 'Important tickets', tickets: 1, ticketToMerge: 6 },
    { kind: 'Normal tickets', tickets: 2, ticketToMerge: 29 },
  ]);
});

test('measure - collecting data for the first two weeks', () => {
  assert.deepEqual(buildMeasurement(data({ firstEventAt: '2026-10-25T00:00:00Z' }), now).collecting, { days: 5, needed: 14 });
  assert.deepEqual(buildMeasurement(data({ firstEventAt: null }), now).collecting, { days: 0, needed: 14 });
});

test('measure - the loader reads the database rows', async () => {
  const db = await testDb();
  const repo = await repoId(db, 'atralice/appmap');
  await upsertPull(db, repo, { number: 10, state: 'merged', draft: false, author: 'claude-bot', headRef: 'claude/1-x', headSha: 's', baseRef: 'main', createdAt: '2026-10-27T12:00:00Z', closedAt: '2026-10-27T15:00:00Z', mergedAt: '2026-10-27T15:00:00Z', closes: [1], hasProof: true, hasSummary: true });
  await recordTicketPick(db, repo, 'atralice', [{ number: 1, important: false }], new Date('2026-10-27T09:00:00Z'));
  await recordStepIn(db, repo, 'atralice', 1, 10, new Date('2026-10-27T11:00:00Z'));
  const d = await loadMeasureData(db, repo, 0);
  assert.deepEqual(d.pulls.map((p) => [p.number, p.closes, p.mergedAt]), [[10, [1], '2026-10-27T15:00:00.000Z']]);
  assert.deepEqual(d.picks.map((p) => [p.ticket, p.count, p.important]), [[1, 1, false]]);
  assert.deepEqual(d.stepIns, [{ ticket: 1, at: '2026-10-27T11:00:00.000Z' }]);
  assert.equal(d.firstEventAt, '2026-10-27T09:00:00.000Z');
});

test('measurement - tokens by step and by model, from the last split of each session; the outcome of a model is its merged tickets (#107)', () => {
  const s = (session: string, at: string, ticket: number | null, split: Array<{ step?: string; model?: string; tokens: number }>) => ({ session, kind: 'stop', at, ticket, tokens: null, split });
  const out = stepsAndModels(
    [
      s('a', '2026-10-01T10:00:00Z', 7, [{ step: 'plan', model: 'opus', tokens: 5 }]),
      // A later split of the same session is a total so far: it replaces the earlier one.
      s('a', '2026-10-01T11:00:00Z', 7, [{ step: 'plan', model: 'opus', tokens: 10 }, { step: 'build', model: 'sonnet', tokens: 40 }]),
      s('b', '2026-10-02T10:00:00Z', 8, [{ model: 'sonnet', tokens: 20 }]),
    ],
    new Set([7]),
  );
  assert.deepEqual(out.bySteps, [{ step: 'plan', tokens: 10, sessions: 1 }, { step: 'build', tokens: 40, sessions: 1 }, { step: 'no step', tokens: 20, sessions: 1 }]);
  assert.deepEqual(out.byModel, [{ model: 'sonnet', tokens: 60, tickets: 2, merged: 1 }, { model: 'opus', tokens: 10, tickets: 1, merged: 1 }]);
});
