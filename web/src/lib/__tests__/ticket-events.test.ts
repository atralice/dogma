import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { testDb } from './pglite';
import { repoId } from '../db/db';
import { checkPick, isStepInCode, recordStepIn, recordTicketPick } from '../db/appmap-events';
import { rebuild } from '../db/rebuild';
import { FakeGitHub } from './fake-github';
import TicketsView from '../../app/r/[owner]/[repo]/tickets/TicketsView';

test('ticket events - a pick is one event per ticket, with the run and its size; IDs and times only', async () => {
  const db = await testDb();
  const repo = await repoId(db, 'atralice/appmap');
  const at = new Date('2026-10-05T19:00:00Z');
  const run = await recordTicketPick(db, repo, 'Atralice', [{ number: 78, important: false }, { number: 79, important: true }], at);
  await recordStepIn(db, repo, 'atralice', 79, 110, 'direction', at);
  const { rows } = await db.query('SELECT source, kind, at, actor, ticket, pr, count, run, important, code FROM appmap.events ORDER BY id');
  assert.deepEqual(rows, [
    { source: 'appmap', kind: 'ticket-pick', at, actor: 'atralice', ticket: 78, pr: null, count: 2, run, important: false, code: null },
    { source: 'appmap', kind: 'ticket-pick', at, actor: 'atralice', ticket: 79, pr: null, count: 2, run, important: true, code: null },
    { source: 'appmap', kind: 'step-in', at, actor: 'atralice', ticket: 79, pr: 110, count: null, run: null, important: null, code: 'direction' },
  ]);
  // Only the database has them: a rebuild resets them (spec 4d).
  await rebuild(db, new FakeGitHub(), ['atralice/appmap']);
  assert.deepEqual((await db.query('SELECT * FROM appmap.events')).rows, []);
});

test('ticket events - what the browser sends is checked', () => {
  assert.deepEqual(checkPick([{ number: 3, important: 'yes' }]), [{ number: 3, important: false }]);
  assert.equal(checkPick([{ number: -1 }]), null);
  assert.equal(checkPick([{ number: 'x' }]), null);
  assert.equal(checkPick([]), null);
  assert.equal(checkPick('78'), null);
  assert.equal(checkPick(Array.from({ length: 51 }, (_, i) => ({ number: i + 1 }))), null);
  assert.equal(isStepInCode('restart'), true);
  assert.equal(isStepInCode('drop table'), false);
});

test('ticket events - "I stepped in" shows on tickets in progress only, and only when AppMap can record it', () => {
  const ticket = (number: number) => ({ number, title: `T${number}`, url: '', body: '', labels: [], author: '', assignees: [], milestone: null });
  const props = { owner: 'a', repo: 'b', tickets: [ticket(1), ticket(2)], contexts: {}, pulls: { 2: { number: 9, url: 'u', draft: false } } };
  const events = { pick: async () => ({ recorded: true }), stepIn: async () => ({ recorded: true }) };
  assert.equal(renderToStaticMarkup(createElement(TicketsView, { ...props, events })).match(/I stepped in/g)?.length, 1);
  assert.equal(renderToStaticMarkup(createElement(TicketsView, props)).match(/I stepped in/g), null);
});
