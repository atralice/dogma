import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { load, validate } from '../cli-adapter.js';
import { blueprintRev, GitDirFS } from '../git-fs.js';

type Files = Record<string, string>;
const cliPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.js');

const write = (root: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
};
const git = (root: string, ...args: string[]) =>
  execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const decision = (uid: string, id: string, title: string) => `uid: ${uid}
id: ${id}
title: ${title}
scope: module:ui
question:
  type: choice
  instructions: Select one.
  criteria: { a: Option a., b: Option b. }
answer: { value: a, by: antonio, at: 2026-11-15 }
`;
const mapFiles: Files = {
  '.map/appmap.yaml': 'schema_version: 5\nname: app\npeople:\n  - { id: antonio, name: Antonio, role: Developer }\n',
  '.map/modules/ui.yaml': 'id: ui\ntitle: UI kit\npaths: [src/ui/**]\n',
  '.map/control.yaml': 'developer: antonio\n',
  'src/ui/a.ts': 'export const a = 1;\n',
};

/** A repo on `main` with the map, and a `blueprint` branch of its own history that holds `blueprint`. */
function repo(main: Files, blueprint?: Files): string {
  const root = mkdtempSync(join(tmpdir(), 'appmap-blueprint-'));
  git(root, 'init', '-q', '-b', 'main');
  write(root, main);
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'main');
  if (blueprint) {
    git(root, 'checkout', '-q', '--orphan', 'blueprint');
    git(root, 'rm', '-rfq', '.');
    write(root, blueprint);
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'blueprint');
    git(root, 'checkout', '-q', 'main');
  }
  return root;
}

test('with no blueprint branch, the decisions come from the map folder, as before', async () => {
  const root = repo({ ...mapFiles, [`.map/decisions/${U1}.yaml`]: decision(U1, 'D-1', 'In the map') });
  assert.equal(blueprintRev(root), null);
  const { map } = await load(root);
  assert.deepEqual(map.decisions.map(d => d.data.title), ['In the map']);
  assert.deepEqual(map.errors, []);
});

test('with a blueprint branch, the decisions come from it, and the code branch needs no decision file', async () => {
  const root = repo(mapFiles, {
    [`decisions/${U1}.yaml`]: decision(U1, 'D-1', 'Qué ve el coach'),
    [`decisions/${U2}.yaml`]: decision(U2, 'D-2', 'Second'),
    'plans/001-first.md': '# Plan 001\n',
  });
  assert.equal(blueprintRev(root)?.rev, 'refs/heads/blueprint');
  const { map } = await load(root);
  // Non-ASCII text survives the byte-counted batch read.
  assert.deepEqual(map.decisions.map(d => d.data.title), ['Qué ve el coach', 'Second']);
  assert.deepEqual(map.decisions.map(d => d.file), [`decisions/${U1}.yaml`, `decisions/${U2}.yaml`]);
  assert.deepEqual(map.errors, []);
  assert.deepEqual((await validate(root)).errors, []);
});

test('decisions in both places: the blueprint branch is read and the map folder is reported, never mixed', async () => {
  const root = repo({ ...mapFiles, [`.map/decisions/${U2}.yaml`]: decision(U2, 'D-2', 'Left in the map') }, { [`decisions/${U1}.yaml`]: decision(U1, 'D-1', 'On blueprint') });
  const { map } = await load(root);
  assert.deepEqual(map.decisions.map(d => d.data.title), ['On blueprint']);
  assert.equal(map.errors.length, 1);
  assert.match(map.errors[0].error, /blueprint branch.*1 file .*not read/);
  assert.equal(map.errors[0].fatal, false);
  // validate fails, so the leftover cannot stay unseen.
  assert.equal((await validate(root)).errors.length, 1);
});

test('the local blueprint branch wins over the copy of the remote; with no local branch, the copy is read', async () => {
  const root = repo(mapFiles, { [`decisions/${U1}.yaml`]: decision(U1, 'D-1', 'Remote copy') });
  // Make the commit look like a fetched remote branch, then move the local branch ahead.
  git(root, 'update-ref', 'refs/remotes/origin/blueprint', 'refs/heads/blueprint');
  git(root, 'checkout', '-q', 'blueprint');
  write(root, { [`decisions/${U1}.yaml`]: decision(U1, 'D-1', 'Local branch') });
  git(root, 'commit', '-qam', 'local');
  git(root, 'checkout', '-q', 'main');
  assert.deepEqual((await load(root)).map.decisions.map(d => d.data.title), ['Local branch']);
  git(root, 'branch', '-qD', 'blueprint');
  assert.equal(blueprintRev(root)?.rev, 'refs/remotes/origin/blueprint');
  assert.deepEqual((await load(root)).map.decisions.map(d => d.data.title), ['Remote copy']);
});

test('GitDirFS reads one folder and nothing else', async () => {
  const root = repo(mapFiles, { [`decisions/${U1}.yaml`]: decision(U1, 'D-1', 'One'), 'plans/001-first.md': '# Plan 001\n' });
  const fs = new GitDirFS(root, 'refs/heads/blueprint', 'decisions');
  assert.deepEqual(await fs.readDir('decisions'), [`${U1}.yaml`]);
  assert.deepEqual(await fs.readDir('plans'), []);
  assert.equal(await fs.readFile('plans/001-first.md'), null);
  assert.match((await fs.readFile(`decisions/${U1}.yaml`)) ?? '', /title: One/);
  // A commit that does not exist reads as empty, with no throw.
  assert.deepEqual(await new GitDirFS(root, 'refs/heads/none', 'decisions').readDir('decisions'), []);
});

test('map validate says which copy of the decisions it read', () => {
  const root = repo(mapFiles, { [`decisions/${U1}.yaml`]: decision(U1, 'D-1', 'One') });
  const run = spawnSync('node', [cliPath, 'validate'], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Decisions: the blueprint branch \(blueprint at [0-9a-f]{7}\)/);
  rmSync(root, { recursive: true, force: true });
});
