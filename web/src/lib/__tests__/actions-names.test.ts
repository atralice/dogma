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

test('names - the App reader reads every page of secrets and variables, and keeps names only', async () => {
  const { generateKeyPairSync } = await import('crypto');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GITHUB_AUTH_MODE = 'app';
  process.env.GITHUB_APP_ID = '1';
  process.env.GITHUB_APP_PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const realFetch = globalThis.fetch;
  const page = (url: string, body: unknown, next?: string) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json', ...(next && { link: `<https://api.github.com${next}>; rel="next"` }) } });
  globalThis.fetch = (async (input: string) => {
    const url = String(input).replace('https://api.github.com', '');
    if (url.endsWith('/installation')) return page(url, { id: 7 });
    if (url.includes('/access_tokens')) return page(url, { token: 't' });
    if (url.startsWith('/repos/a/b/actions/secrets')) return page(url, { secrets: [{ name: 'S1' }] });
    if (url.includes('/actions/variables') && !url.includes('page=2')) return page(url, { variables: Array.from({ length: 30 }, (_, i) => ({ name: `V${i}`, value: VALUE })) }, '/repos/a/b/actions/variables?per_page=100&page=2');
    if (url.includes('/actions/variables')) return page(url, { variables: [{ name: 'V30', value: VALUE }] });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  try {
    const { appReader } = await import('../db/github-reader');
    const names = await appReader().actionsNames('a/b');
    assert.equal(names.length, 32);
    assert.deepEqual(names.at(-1), { name: 'V30', kind: 'variable' });
    assert.ok(!JSON.stringify(names).includes(VALUE));
  } finally {
    globalThis.fetch = realFetch;
  }
});
