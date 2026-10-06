import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { testDb } from './pglite';
import { repoId } from '../db/db';
import { checkReport, lastLocalChecks, saveLocalChecks } from '../db/local-checks';

const now = new Date('2026-10-05T21:00:00Z');
const ids = new Set(['node', 'database-url']);

test('local checks - only known ids and statuses, a machine hash and a sane time are kept', () => {
  const r = checkReport({ machine: 'abc123abc123', at: '2026-10-05T20:59:00Z', results: [{ id: 'node', status: 'present', version: 'v22' }, { id: 'database-url', status: 'postgres://secret' }, { id: 'other', status: 'missing' }] }, ids, now);
  assert.deepEqual(r, { machine: 'abc123abc123', at: '2026-10-05T20:59:00.000Z', results: [{ id: 'node', status: 'present' }] });
  assert.equal(checkReport({ machine: 'My MacBook', results: [] }, ids, now), null);
  assert.equal(checkReport({ machine: 'abc123abc123', at: '2030-01-01', results: [] }, ids, now)!.at, now.toISOString());
});

test('local checks - the Control page shows the last result of each requirement, with the machine and the time', async () => {
  const db = await testDb();
  const repo = await repoId(db, 'atralice/appmap');
  await saveLocalChecks(db, repo, { machine: 'aaaaaaaaaaaa', at: '2026-10-05T10:00:00.000Z', results: [{ id: 'node', status: 'missing' }] });
  await saveLocalChecks(db, repo, { machine: 'bbbbbbbbbbbb', at: '2026-10-05T11:00:00.000Z', results: [{ id: 'node', status: 'present' }, { id: 'database-url', status: 'missing' }] });
  await saveLocalChecks(db, repo, { machine: 'aaaaaaaaaaaa', at: '2026-10-05T12:00:00.000Z', results: [{ id: 'node', status: 'wrong-version' }] });
  assert.deepEqual(await lastLocalChecks(db, repo), {
    'database-url': { status: 'missing', machine: 'bbbbbbbbbbbb', at: '2026-10-05T11:00:00.000Z' },
    node: { status: 'wrong-version', machine: 'aaaaaaaaaaaa', at: '2026-10-05T12:00:00.000Z' },
  });
});
