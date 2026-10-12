import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { testDb } from './pglite';
import { repoId } from '../db/db';
import { agentsRunning, checkUsage, recordUsage } from '../db/usage';
import { MIGRATIONS, migrate } from '../db/migrations';
import { dropAll } from '../db/rebuild';

const now = new Date('2026-10-05T20:00:00Z');
const base = { kind: 'session-start', repo: 'Atralice/AppMap', session: 'a'.repeat(32), at: '2026-10-05T19:00:00Z' };

test('usage - the server keeps ids, counts and times only; anything else is dropped', () => {
  const e = checkUsage({ ...base, kind: 'session-end', tokens: 1200, input: 200, output: 900, cacheWrite: 100, cacheRead: 50_000, ms: 60000, ticket: 43, prompt: 'secret prompt', file: '/etc/passwd' }, now);
  assert.deepEqual(e, { kind: 'session-end', harness: 'claude-code', repo: 'atralice/appmap', folder: null, session: 'a'.repeat(32), at: new Date(base.at), ticket: 43, tokens: 1200, input: 200, output: 900, cacheWrite: 100, cacheRead: 50_000, ms: 60000, split: null });
  assert.ok(!JSON.stringify(e).includes('secret'));
  // The split by step and model (#107): ids and counts only; a part with any other field is refused.
  assert.deepEqual((checkUsage({ ...base, split: [{ step: 'plan', model: 'claude-opus-5-5', tokens: 9 }] }, now) as any).split, [{ step: 'plan', model: 'claude-opus-5-5', tokens: 9 }]);
  assert.equal((checkUsage({ ...base, split: [{ step: 'plan', tokens: 9, prompt: 'secret' }] }, now) as any).split, null);
  assert.deepEqual(checkUsage({ ...base, kind: 'run-agent' }, now), { error: 'Unknown kind.' });
  assert.deepEqual(checkUsage({ ...base, session: 'not a hash' }, now), { error: 'session: a hash.' });
  assert.deepEqual(checkUsage({ ...base, repo: '../x' }, now), { error: 'repo: owner/repo.' });
  assert.deepEqual(checkUsage({ ...base, harness: 'Grok Build' }, now), { error: 'harness: a short id.' });
  assert.deepEqual(checkUsage({ ...base, repo: undefined }, now), { error: 'Send repo or folder.' });
  assert.deepEqual(checkUsage({ ...base, repo: undefined, folder: '/home/me' }, now), { error: 'folder: a hash.' });
  // A clock that is days off is not trusted; a negative count is dropped.
  const off = checkUsage({ ...base, at: '2020-01-01T00:00:00Z', tokens: -5 }, now) as any;
  assert.deepEqual([off.at, off.tokens], [now, null]);
});

test('usage - agents running now: sessions that started, are active in the last hour, and have not ended', async () => {
  const db = await testDb();
  const repo = await repoId(db, 'atralice/appmap');
  const ev = (kind: string, session: string, at: string) => recordUsage(db, checkUsage({ ...base, kind, session, at }, new Date(at)) as any);
  await ev('session-start', '1'.repeat(32), '2026-10-05T19:00:00Z');
  await ev('stop', '1'.repeat(32), '2026-10-05T19:40:00Z');
  await ev('session-start', '2'.repeat(32), '2026-10-05T19:10:00Z');
  await ev('session-end', '2'.repeat(32), '2026-10-05T19:30:00Z');
  // Started, then quiet for hours: not running.
  await ev('session-start', '3'.repeat(32), '2026-10-05T12:00:00Z');
  assert.equal(await agentsRunning(db, repo, now), 1);
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM appmap.events`);
  assert.deepEqual(rows, [{ n: 0 }]);
});

test('usage - every session counts: no repo, another harness; a rebuild keeps them all', async () => {
  const db = await testDb();
  const folder = 'f'.repeat(32);
  await recordUsage(db, checkUsage({ ...base, repo: undefined, folder, harness: 'grok-build' }, now) as any);
  await recordUsage(db, checkUsage({ ...base, session: 'b'.repeat(32), at: '2026-10-05T19:30:00Z' }, now) as any);
  await dropAll(db);
  await migrate(db);
  const { rows } = await db.query(`SELECT harness, repo, folder FROM appmap_usage.events ORDER BY id`);
  assert.deepEqual(rows, [
    { harness: 'grok-build', repo: null, folder },
    { harness: 'claude-code', repo: 'atralice/appmap', folder: null },
  ]);
  // The repo comes back with a new id, and its events are its own again.
  assert.equal(await agentsRunning(db, await repoId(db, 'atralice/appmap'), now), 1);
});

test('usage - migration 009 moves the plugin events out of appmap.events, by repo name', async () => {
  const db = await testDb(MIGRATIONS.filter((m) => m.id < '009'));
  const repo = await repoId(db, 'atralice/appmap');
  await db.query(`INSERT INTO appmap.events (repo_id, source, kind, at, session, tokens) VALUES ($1, 'plugin', 'session-end', now(), $2, 50)`, [repo, 'c'.repeat(32)]);
  await db.query(`INSERT INTO appmap.events (repo_id, source, kind, at, ticket) VALUES ($1, 'appmap', 'ticket-pick', now(), 4)`, [repo]);
  await migrate(db);
  assert.deepEqual((await db.query(`SELECT source FROM appmap.events`)).rows, [{ source: 'appmap' }]);
  // Its token number counted cache reads: migration 010 clears it.
  assert.deepEqual((await db.query(`SELECT harness, repo, kind, tokens FROM appmap_usage.events`)).rows, [{ harness: 'claude-code', repo: 'atralice/appmap', kind: 'session-end', tokens: null }]);
});

test('usage - the four kinds of tokens are stored each on its own', async () => {
  const db = await testDb();
  await recordUsage(db, checkUsage({ ...base, kind: 'stop', tokens: 24, input: 11, output: 9, cacheWrite: 4, cacheRead: 100 }, now) as any);
  const { rows } = await db.query(`SELECT tokens::int, input_tokens::int, output_tokens::int, cache_write_tokens::int, cache_read_tokens::int FROM appmap_usage.events`);
  assert.deepEqual(rows, [{ tokens: 24, input_tokens: 11, output_tokens: 9, cache_write_tokens: 4, cache_read_tokens: 100 }]);
});

test('usage - migration 010 clears the token numbers from before the split, and only those', async () => {
  const db = await testDb(MIGRATIONS.filter((m) => m.id < '010'));
  await db.query(`INSERT INTO appmap_usage.events (harness, repo, session, kind, at, tokens, ms) VALUES ('claude-code', 'atralice/appmap', $1, 'stop', now(), 320000000, 60000)`, ['d'.repeat(32)]);
  await migrate(db);
  await recordUsage(db, checkUsage({ ...base, kind: 'stop', tokens: 24, input: 11, output: 9, cacheWrite: 4, cacheRead: 100 }, now) as any);
  // A rebuild runs the migrations again: the new event keeps its number.
  await dropAll(db);
  await migrate(db);
  const { rows } = await db.query(`SELECT tokens::int, ms::int FROM appmap_usage.events ORDER BY id`);
  assert.deepEqual(rows, [{ tokens: null, ms: 60000 }, { tokens: 24, ms: null }]);
});
