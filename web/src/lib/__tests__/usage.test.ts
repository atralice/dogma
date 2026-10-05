import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { testDb } from './pglite';
import { repoId } from '../db/db';
import { agentsRunning, checkUsage, recordUsage } from '../db/usage';

const now = new Date('2026-10-05T20:00:00Z');
const base = { kind: 'session-start', repo: 'Atralice/AppMap', session: 'a'.repeat(32), at: '2026-10-05T19:00:00Z' };

test('usage - the server keeps ids, counts and times only; anything else is dropped', () => {
  const e = checkUsage({ ...base, kind: 'session-end', tokens: 1200, ms: 60000, ticket: 43, prompt: 'secret prompt', file: '/etc/passwd' }, now);
  assert.deepEqual(e, { kind: 'session-end', repo: 'atralice/appmap', session: 'a'.repeat(32), at: new Date(base.at), ticket: 43, tokens: 1200, ms: 60000 });
  assert.ok(!JSON.stringify(e).includes('secret'));
  assert.deepEqual(checkUsage({ ...base, kind: 'run-agent' }, now), { error: 'Unknown kind.' });
  assert.deepEqual(checkUsage({ ...base, session: 'not a hash' }, now), { error: 'session: a hash.' });
  assert.deepEqual(checkUsage({ ...base, repo: '../x' }, now), { error: 'repo: owner/repo.' });
  // A clock that is days off is not trusted; a negative count is dropped.
  const off = checkUsage({ ...base, at: '2020-01-01T00:00:00Z', tokens: -5 }, now) as any;
  assert.deepEqual([off.at, off.tokens], [now, null]);
});

test('usage - agents running now: sessions that started, are active in the last hour, and have not ended', async () => {
  const db = await testDb();
  const repo = await repoId(db, 'atralice/appmap');
  const ev = (kind: string, session: string, at: string) => recordUsage(db, repo, checkUsage({ ...base, kind, session, at }, new Date(at)) as any);
  await ev('session-start', '1'.repeat(32), '2026-10-05T19:00:00Z');
  await ev('stop', '1'.repeat(32), '2026-10-05T19:40:00Z');
  await ev('session-start', '2'.repeat(32), '2026-10-05T19:10:00Z');
  await ev('session-end', '2'.repeat(32), '2026-10-05T19:30:00Z');
  // Started, then quiet for hours: not running.
  await ev('session-start', '3'.repeat(32), '2026-10-05T12:00:00Z');
  assert.equal(await agentsRunning(db, repo, now), 1);
  const { rows } = await db.query(`SELECT DISTINCT source FROM appmap.events`);
  assert.deepEqual(rows, [{ source: 'plugin' }]);
});
