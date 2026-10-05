import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { Requirement } from '@appmap/core';
import { testDb } from './pglite';
import { FakeGitHub } from './fake-github';
import { repoId } from '../db/db';
import { actionsNamesFrom, importedNames, saveNames, ACTIONS } from '../db/secret-names';
import { namesDrift } from '../env-drift';
import { rebuild } from '../db/rebuild';

const VALUE = 'sk_live_this_must_never_be_kept';

test('names - only names leave the GitHub answers: a variable value is dropped', () => {
  const names = actionsNamesFrom(
    { secrets: [{ name: 'RAILWAY_TOKEN' }, { name: 'not a name; drop table' }] },
    { variables: [{ name: 'NODE_VERSION', value: VALUE } as any] },
  );
  assert.deepEqual(names, [{ name: 'RAILWAY_TOKEN', kind: 'secret' }, { name: 'NODE_VERSION', kind: 'variable' }]);
  assert.ok(!JSON.stringify(names).includes(VALUE));
  assert.deepEqual(actionsNamesFrom(null, null), []);
});

const env = (name: string): Requirement => ({ id: name.toLowerCase().replace(/_/g, '-'), kind: 'env', name, description: 'd', required: true, get: 'g' });

test('names - drift both ways: drafts marked CI, and map names no provider has', () => {
  const drift = namesDrift('atralice/appmap', [env('GITHUB_APP_ID'), env('DATABASE_URL'), { ...env('node'), kind: 'cli' }], [
    { name: 'GITHUB_APP_ID', kind: 'secret' },
    { name: 'RAILWAY_TOKEN', kind: 'secret' },
  ]);
  assert.deepEqual(drift.drafts, [{ name: 'RAILWAY_TOKEN', kind: 'secret' }]);
  assert.deepEqual(drift.onlyInMap, [{ id: 'database-url', name: 'DATABASE_URL' }]);
  assert.deepEqual(drift.matched, ['GITHUB_APP_ID']);
  assert.match(drift.addPrompt, /- RAILWAY_TOKEN \(a GitHub Actions secret\)/);
  assert.match(drift.addPrompt, /never look up, print or write a value/);
  assert.equal(namesDrift('a/b', [], []).addPrompt, '');
});

test('names - stored by name in the database, and a rebuild reads them again', async () => {
  const db = await testDb();
  const repo = await repoId(db, 'atralice/appmap');
  await saveNames(db, repo, ACTIONS, [{ name: 'RAILWAY_TOKEN', kind: 'secret' }], new Date('2026-10-05T20:00:00Z'));
  assert.deepEqual(await importedNames(db, repo), { names: [{ name: 'RAILWAY_TOKEN', kind: 'secret' }], importedAt: '2026-10-05T20:00:00.000Z' });
  const columns = (await db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'secret_names'`)).rows.map((r) => r.column_name);
  assert.ok(!columns.some((c) => /value/.test(c)));
  await rebuild(db, new FakeGitHub({ actions: [{ name: 'RAILWAY_TOKEN', kind: 'secret' }, { name: 'NODE_VERSION', kind: 'variable' }] }), ['atralice/appmap']);
  assert.deepEqual((await importedNames(db, await repoId(db, 'atralice/appmap'))).names.map((n) => n.name), ['NODE_VERSION', 'RAILWAY_TOKEN']);
  // Without the App's permissions the rebuild goes on, with no names.
  const gh = new FakeGitHub();
  gh.actionsNames = async () => { throw new Error('403'); };
  const counts = await rebuild(db, gh, ['atralice/appmap']);
  assert.equal(counts['atralice/appmap']['secret names'], 0);
  assert.equal((await importedNames(db, await repoId(db, 'atralice/appmap'))).importedAt, null);
  // A provider with no names was still read: the page says so.
  await rebuild(db, new FakeGitHub({ actions: [] }), ['atralice/appmap']);
  assert.notEqual((await importedNames(db, await repoId(db, 'atralice/appmap'))).importedAt, null);
});
