import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { PROOF_START, SUMMARY_START } from '@appmap/core';
import { testDb } from './pglite';
import { repoId } from '../db/db';
import { MIGRATIONS, migrate } from '../db/migrations';
import { closingIssues, pullMetrics, pullRow, type GitHubPull } from '../db/pulls';
import { rebuild, syncRepo } from '../db/rebuild';
import { FakeGitHub, pull } from './fake-github';

const REPO = 'atralice/appmap';

const PULLS: GitHubPull[] = [
  pull(1, { merged_at: '2026-10-01T14:00:00Z', closed_at: '2026-10-01T14:00:00Z', body: `Closes #43\n${SUMMARY_START}\nplain words\n${PROOF_START}\nproof` }),
  pull(2, { merged_at: '2026-10-02T10:00:00Z', closed_at: '2026-10-02T10:00:00Z', created_at: '2026-10-01T22:00:00Z', body: 'Fixes https://github.com/atralice/appmap/issues/7, closes other/repo#9' }),
  pull(3, { closed_at: '2026-10-03T09:00:00Z' }),
  pull(4, { state: 'open', draft: true }),
];

const reader = (pulls: GitHubPull[] = PULLS) =>
  new FakeGitHub({
    pulls,
    files: { 1: ['web/src/lib/db/client.ts'], 4: ['packages/core/src/loader.ts'] },
    reviews: { 1: [{ id: 11, state: 'APPROVED', user: { login: 'atralice' }, submitted_at: '2026-10-01T13:00:00Z' }] },
    commits: [
      { sha: 'c1', at: '2026-10-01T14:00:00Z', author: 'atralice', files: ['web/src/lib/db/client.ts'], pr: 1 },
      { sha: 'c2', at: '2026-10-03T08:00:00Z', author: 'atralice', files: ['README.md'] },
    ],
  });

/** Every row of every AppMap table, ordered, so two states compare. */
async function snapshot(db: Awaited<ReturnType<typeof testDb>>, table: string) {
  return (await db.query(`SELECT * FROM appmap.${table} ORDER BY 1, 2`)).rows;
}

test('db - migrations run once, and again as a no-op', async () => {
  const db = await testDb();
  assert.deepEqual(await migrate(db), []);
  const { rows } = await db.query<{ id: string }>('SELECT id FROM appmap.schema_migrations ORDER BY id');
  assert.deepEqual(rows.map((r) => r.id), MIGRATIONS.map((m) => m.id));
});

test('db - 012 renames stored zone ids to module ids (D-40), once', async () => {
  const before = MIGRATIONS.filter((m) => m.id < '012');
  const db = await testDb(before);
  const repo = await repoId(db, REPO);
  await db.exec(`
    INSERT INTO appmap.pr_subjects (repo_id, pr, subject) VALUES (${repo}, 1, 'zone:web'), (${repo}, 1, 'module:web'), (${repo}, 2, 'zone:core'), (${repo}, 2, 'feature:sign-in');
    INSERT INTO appmap.commit_subjects (repo_id, sha, subject) VALUES (${repo}, 'c1', 'zone:cli');
  `);
  assert.deepEqual((await migrate(db))[0], '012_module_subjects');
  const subjects = async (table: string) => (await db.query<{ subject: string }>(`SELECT subject FROM appmap.${table} ORDER BY 1`)).rows.map((r) => r.subject);
  assert.deepEqual(await subjects('pr_subjects'), ['feature:sign-in', 'module:core', 'module:web']);
  assert.deepEqual(await subjects('commit_subjects'), ['module:cli']);
});

test('db - every text column holds an id, never text from the code (spec 4d)', async () => {
  const db = await testDb();
  // A new text column must be an id: a login, a branch name, a sha, a uid, a map id or a short code. Add it here only then.
  const IDS = new Set([
    'full_name', 'login', 'page', 'kind', 'ref', 'source', 'actor', 'sha', 'session', 'delivery', 'state', 'author',
    'head_ref', 'head_sha', 'base_ref', 'action', 'id', 'subject', 'person_id', 'invited_by', 'code_hash',
  ]);
  const { rows } = await db.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'appmap' AND data_type IN ('text', 'character varying', 'json', 'jsonb', 'ARRAY')`,
  );
  const bad = rows.filter((r) => !IDS.has(r.column_name) && !(r.table_name === 'pull_requests' && r.column_name === 'closes'));
  assert.deepEqual(bad, []);
});

test('db - a pull request row keeps flags and numbers, not its description', () => {
  const row = pullRow(PULLS[0], REPO);
  assert.equal(row.state, 'merged');
  assert.equal(row.author, 'atralice');
  assert.deepEqual(row.closes, [43]);
  assert.equal(row.hasProof, true);
  assert.equal(row.hasSummary, true);
  assert.ok(!JSON.stringify(row).includes('plain words'));
  // A description that only names the markers in its text has no proof.
  assert.equal(pullRow(pull(7, { body: `It adds \`${PROOF_START}\` blocks.` }), REPO).hasProof, false);
  assert.deepEqual(closingIssues('Fixes https://github.com/atralice/appmap/issues/7, closes other/repo#9 and Resolves: #12', REPO), [7, 12]);
});

test('db - rebuild drill: PR metrics come back the same; sessions, read state and DB-only events reset', async () => {
  const db = await testDb();
  // The live database: synced from GitHub, then used.
  await syncRepo(db, reader(), REPO);
  const id = await repoId(db, REPO);
  await db.query(`INSERT INTO appmap.users (login) VALUES ('atralice')`);
  await db.query(`INSERT INTO appmap.visits (login, repo_id, page, last_at) VALUES ('atralice', $1, 'dashboard', now())`, [id]);
  await db.query(`INSERT INTO appmap.events (repo_id, source, kind, at, ticket) VALUES ($1, 'appmap', 'ticket-pick', now(), 43)`, [id]);
  const DERIVED = ['pull_requests', 'pr_subjects', 'commits', 'commit_subjects', 'reviews'];
  const derived = async () => Object.fromEntries(await Promise.all(DERIVED.map(async (t) => [t, (await snapshot(db, t)).map(({ repo_id, ...r }) => r)])));
  const before = { metrics: await pullMetrics(db, id), derived: await derived() };
  assert.deepEqual(before.derived.pr_subjects.filter((r: any) => r.pr === 1).map((r: any) => r.subject), ['feature:database', 'module:web-db', 'surface:mission-control']);
  assert.deepEqual(before.derived.commit_subjects, [{ sha: 'c2', subject: 'module:docs' }]);
  assert.deepEqual(before.metrics, {
    merged: 2,
    closed: 1,
    mergedWithProof: 1,
    mergedPerDay: { '2026-10-01': 1, '2026-10-02': 1 },
    medianHoursToMerge: 8,
  });

  // The drill: delete everything and rebuild from GitHub.
  const counts = await rebuild(db, reader());
  // Three closed pull requests; the open one is read live, not stored.
  assert.deepEqual(counts, { [REPO]: { 'pull requests': 3, commits: 2 } });
  const newId = await repoId(db, REPO);
  assert.deepEqual(await pullMetrics(db, newId), before.metrics);
  assert.deepEqual(await derived(), before.derived);
  for (const table of ['users', 'visits', 'events', 'audit_log']) {
    assert.deepEqual(await snapshot(db, table), [], `${table} starts fresh`);
  }
});

test('db - a rebuild reads every repo the App has when none is named, and touches no other schema', async () => {
  const db = await testDb();
  await db.exec('CREATE TABLE public.not_ours (id int); INSERT INTO public.not_ours VALUES (1);');
  const counts = await rebuild(db, new FakeGitHub({ repos: ['a/one', 'B/Two'], pulls: [pull(9)] }));
  assert.deepEqual(Object.keys(counts), ['a/one', 'b/two']);
  assert.deepEqual((await db.query('SELECT id FROM public.not_ours')).rows, [{ id: 1 }]);
});

test('db - a rebuild of named repos deletes and rebuilds only those; other repos and the users stay', async () => {
  const db = await testDb();
  await syncRepo(db, reader(), REPO);
  await syncRepo(db, reader([pull(77)]), 'atralice/gb');
  await db.query(`INSERT INTO appmap.users (login) VALUES ('atralice')`);
  const gb = await repoId(db, 'atralice/gb');
  await db.query(`INSERT INTO appmap.events (repo_id, source, kind, at) VALUES ($1, 'appmap', 'ticket-pick', now())`, [gb]);
  await rebuild(db, reader(), [REPO]);
  assert.deepEqual((await db.query('SELECT number FROM appmap.pull_requests WHERE repo_id = $1', [gb])).rows, [{ number: 77 }]);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM appmap.events WHERE repo_id = $1', [gb])).rows[0].n, 1);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM appmap.users')).rows[0].n, 1);
  assert.equal((await pullMetrics(db, await repoId(db, REPO))).merged, 2);
});

test('db - the usage tables are gone after the migrations (D-175-4)', async () => {
  const db = await testDb();
  const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.schemata WHERE schema_name = 'appmap_usage'`);
  assert.equal(rows[0].n, 0);
});

test('db - the imported names tables are gone after the migrations (D-183-1)', async () => {
  const db = await testDb();
  const { rows } = await db.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'appmap' AND table_name IN ('secret_names', 'name_imports')`,
  );
  assert.deepEqual(rows, []);
});
