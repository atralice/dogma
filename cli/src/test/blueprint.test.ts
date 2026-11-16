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
    // The mark in the map that says where the decisions are.
    writeFileSync(join(root, '.map/appmap.yaml'), main['.map/appmap.yaml'] + 'decisions: blueprint\n');
    git(root, 'commit', '-qam', 'mark');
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

// --- The blueprint folder and `map blueprint` (D-78, D-79) ---

const cli = (root: string, ...args: string[]) => spawnSync('node', [cliPath, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
const proposal = (uid: string, id: string) => decision(uid, id, `Proposal ${id}`).replace(/^answer:.*\n/m, 'proposed: { value: a, by: claude, at: 2026-11-15, why: It is simpler. }\n');
const withAgent = { ...mapFiles, '.map/appmap.yaml': mapFiles['.map/appmap.yaml'] + '  - { id: claude, name: Claude, role: Coding agent, agent: true }\n' };

/** A repo with a bare remote `origin` that has `main`. */
function repoWithRemote(main: Files): { root: string; remote: string } {
  const root = repo(main);
  const remote = mkdtempSync(join(tmpdir(), 'appmap-blueprint-remote-'));
  git(remote, 'init', '-q', '--bare', '-b', 'main');
  git(root, 'remote', 'add', 'origin', remote);
  git(root, 'push', '-q', 'origin', 'main');
  return { root, remote };
}

test('map blueprint starts a branch with no code, in one folder that every worktree of the repo shares', () => {
  const root = repo(mapFiles);
  const first = cli(root, 'blueprint');
  assert.equal(first.status, 0, first.stderr);
  const folder = first.stdout.trim().split('\n').pop()!;
  assert.match(first.stdout, /Started the blueprint/);
  assert.ok(folder.endsWith('/.blueprint'));
  // The branch shares no history with the code and has no code file.
  assert.equal(spawnSync('git', ['-C', root, 'merge-base', 'main', 'blueprint']).status, 1);
  assert.deepEqual(git(root, 'ls-tree', '-r', '--name-only', 'blueprint').trim().split('\n').sort(), ['.github/workflows/blueprint.yml', 'README.md', 'decisions/.gitkeep', 'plans/.gitkeep']);
  // The folder does not show as a change of the code. The only change is the mark in the map.
  assert.equal(git(root, 'status', '--porcelain').trim(), 'M .map/appmap.yaml');
  // A second run, and a run from another worktree of the code, give the same folder and start nothing.
  git(root, 'worktree', 'add', '-q', '-b', 'feature', join(root, 'wt'));
  for (const cwd of [root, join(root, 'wt')]) {
    const again = cli(cwd, 'blueprint');
    assert.equal(again.stdout.trim(), folder, again.stderr);
  }
});

test('the blueprint folder is read first, so validate checks a proposal before it is saved', async () => {
  const root = repo(withAgent);
  const folder = cli(root, 'blueprint').stdout.trim().split('\n').pop()!;
  write(folder, { [`decisions/${U1}.yaml`]: proposal(U1, 'D-1') });
  const { map } = await load(root);
  assert.equal(map.blueprint, true);
  assert.deepEqual(map.decisions.map(d => d.data.id), ['D-1']);
  assert.match(cli(root, 'validate').stdout, /Decisions: the blueprint folder \(.*\.blueprint\)/);
});

test('map blueprint save pushes the change; a decision id that another change took first stops the push', async () => {
  const { root, remote } = repoWithRemote(withAgent);
  const folder = cli(root, 'blueprint').stdout.trim().split('\n').pop()!;
  write(folder, { [`decisions/${U1}.yaml`]: proposal(U1, 'D-1') });
  const saved = cli(root, 'blueprint', 'save', 'Record D-1');
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /Saved to the blueprint branch/);
  assert.match(git(remote, 'ls-tree', '-r', '--name-only', 'blueprint'), new RegExp(U1));
  assert.match(cli(root, 'blueprint', 'save', 'again').stdout, /Nothing to save/);

  // A second clone starts from the same blueprint and takes D-2. The first repo also takes D-2 and saves first.
  const other = mkdtempSync(join(tmpdir(), 'appmap-blueprint-clone-'));
  git(other, 'clone', '-q', remote, '.');
  const otherFolder = cli(other, 'blueprint').stdout.trim().split('\n').pop()!;
  write(folder, { [`decisions/${U2}.yaml`]: proposal(U2, 'D-2') });
  assert.equal(cli(root, 'blueprint', 'save', 'Record D-2').status, 0);
  const U3 = '33333333-3333-4333-8333-333333333333';
  write(otherFolder, { [`decisions/${U3}.yaml`]: proposal(U3, 'D-2') });
  const clash = cli(other, 'blueprint', 'save', 'Record my D-2');
  assert.equal(clash.status, 1);
  assert.match(clash.stderr, /Two decisions have the same id: D-2.*Nothing was pushed/s);
  assert.doesNotMatch(git(remote, 'ls-tree', '-r', '--name-only', 'blueprint'), new RegExp(U3));
  // With the next free id, the same save goes through.
  write(otherFolder, { [`decisions/${U3}.yaml`]: proposal(U3, 'D-3') });
  const fixed = cli(other, 'blueprint', 'save', 'Record D-3');
  assert.equal(fixed.status, 0, fixed.stderr);
  assert.match(git(remote, 'ls-tree', '-r', '--name-only', 'blueprint'), new RegExp(U3));
});

test('a repo that keeps its decisions on the blueprint does not read as a repo with no decisions', async () => {
  // The copy of the repo has no blueprint branch, as a CI checkout that did not fetch it.
  const root = repo({ ...mapFiles, '.map/appmap.yaml': mapFiles['.map/appmap.yaml'] + 'decisions: blueprint\n' });
  const { map } = await load(root);
  assert.equal(map.errors.filter(e => e.fatal).length, 1);
  assert.match(map.errors[0].error, /live on the blueprint branch.*git fetch origin blueprint/);
  const check = cli(root, 'check', 'src/ui/a.ts');
  assert.equal(check.status, 1);
  assert.equal(check.stdout, '');
  assert.equal(cli(root, 'validate').status, 1);
});

test('in a repo with a blueprint, the check, the hook and the agents block send a proposal to the blueprint (D-79)', async () => {
  const critical = { ...withAgent, '.map/control.yaml': 'developer: antonio\nstakeholder: antonio\ncritical:\n  - { subject: module:ui, decides: stakeholder, by: antonio, at: 2026-11-15 }\n' };
  const plain = repo(critical);
  const withBlueprint = repo(critical, { 'decisions/.gitkeep': '' });
  const { BLUEPRINT_PROPOSAL_STEPS, PROPOSAL_STEPS, agentsBlock, formatCheck } = await import('@appmap/core');
  const { check, hookDecision } = await import('../cli-adapter.js');
  const texts = async (root: string, blueprint: boolean) => {
    const { map, result } = await check(root, ['src/ui/a.ts']);
    const hook = (await hookDecision({ tool_input: { file_path: join(root, 'src/ui/a.ts') } }))?.hookSpecificOutput.additionalContext ?? '';
    return [formatCheck(map, result), hook, agentsBlock('map', blueprint)];
  };
  for (const text of await texts(withBlueprint, true)) {
    assert.ok(text.includes(BLUEPRINT_PROPOSAL_STEPS), text);
    assert.ok(!text.includes('.map/decisions/'), text);
  }
  for (const text of await texts(plain, false)) assert.ok(text.includes(PROPOSAL_STEPS) && !text.includes('blueprint'), text);
  // Where the file goes, how it leaves, and the one case that waits for an answer.
  for (const part of ['decisions/<uid>.yaml in the blueprint folder', 'map blueprint save', 'If the option that you propose has reverse cost hard, do not merge the change until the person answers', 'Every other proposal does not wait']) {
    assert.ok(BLUEPRINT_PROPOSAL_STEPS.includes(part), part);
  }
  assert.ok(agentsBlock('map', true).includes('Only a proposal that is hard to reverse waits for the answer before the merge.'));
  assert.ok(agentsBlock('map', false).includes('The stakeholder answers each proposal before the merge.'));
});

test('map blueprint does not start an empty blueprint next to decisions in the map', async () => {
  const root = repo({ ...mapFiles, [`.map/decisions/${U1}.yaml`]: decision(U1, 'D-1', 'In the map') });
  const run = cli(root, 'blueprint');
  assert.equal(run.status, 1);
  assert.match(run.stderr, /has 1 decision in \.map\/decisions\/ and no blueprint branch.*Nothing was changed/s);
  assert.equal(blueprintRev(root), null);
  assert.deepEqual((await load(root)).map.decisions.map(d => d.data.id), ['D-1']);
});

test('a new blueprint gets its mark in the map; a blueprint with no mark fails validate', async () => {
  const root = repo(mapFiles);
  cli(root, 'blueprint');
  assert.equal((await load(root)).map.config.decisions, 'blueprint');
  assert.deepEqual((await validate(root)).errors, []);
  write(root, { '.map/appmap.yaml': mapFiles['.map/appmap.yaml'] });
  assert.match((await validate(root)).errors.join('\n'), /this repo has a blueprint, and the map does not say so/);
});

test('map blueprint save finds a taken id from a subfolder, and with files it sends only those', () => {
  const { root, remote } = repoWithRemote(withAgent);
  const folder = cli(root, 'blueprint').stdout.trim().split('\n').pop()!;
  const U3 = '33333333-3333-4333-8333-333333333333';
  write(folder, { [`decisions/${U1}.yaml`]: proposal(U1, 'D-1'), [`decisions/${U2}.yaml`]: proposal(U2, 'D-1') });
  const clash = cli(join(root, 'src/ui'), 'blueprint', 'save', 'Two with one id');
  assert.equal(clash.status, 1);
  assert.match(clash.stderr, /Two decisions have the same id: D-1/);
  // Another session has an unfinished file in the shared folder: a save with a file name leaves it there.
  write(folder, { [`decisions/${U2}.yaml`]: proposal(U2, 'D-2'), [`decisions/${U3}.yaml`]: 'not finished' });
  const one = cli(root, 'blueprint', 'save', 'Record D-2', `decisions/${U2}.yaml`);
  assert.equal(one.status, 0, one.stderr);
  const pushed = git(remote, 'ls-tree', '-r', '--name-only', 'blueprint');
  assert.match(pushed, new RegExp(U2));
  assert.doesNotMatch(pushed, new RegExp(U3));
});

test('map blueprint move takes every decision of the map to a new blueprint in one step, and no command reads zero', async () => {
  const root = repo({ ...withAgent, [`.map/decisions/${U1}.yaml`]: decision(U1, 'D-1', 'First'), [`.map/decisions/${U2}.yaml`]: decision(U2, 'D-2', 'Second') });
  const before = (await load(root)).map.decisions.map(d => d.data);
  const run = cli(root, 'blueprint', 'move', '--cli', 'node cli/bin/map.mjs');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Moved 2 decisions to the blueprint/);
  // The same decisions, now from the blueprint. The map folder has none, and the map has the mark.
  const { map } = await load(root);
  assert.equal(map.blueprint, true);
  assert.deepEqual(map.decisions.map(d => d.data), before);
  assert.deepEqual(map.errors, []);
  assert.deepEqual((await validate(root)).errors, []);
  assert.equal(map.config.decisions, 'blueprint');
  assert.match(git(root, 'status', '--porcelain'), new RegExp(`D \\.map/decisions/${U1}\\.yaml`));
  // The blueprint is one commit with the decisions and the workflow of its check, which runs this repo's CLI.
  assert.equal(git(root, 'rev-list', '--count', 'blueprint').trim(), '1');
  assert.match(git(root, 'show', 'blueprint:.github/workflows/blueprint.yml'), /node cli\/bin\/map\.mjs blueprint check --base \$\{\{ github\.event\.before \}\}/);
  // A second move has nothing to do and says so.
  assert.equal(cli(root, 'blueprint', 'move').status, 1);
});

test('map blueprint check reports an answer that changed or went away, an answer by an agent, and an answer with no words (D-81)', () => {
  const root = repo({ ...withAgent, [`.map/decisions/${U1}.yaml`]: decision(U1, 'D-1', 'First'), [`.map/decisions/${U2}.yaml`]: proposal(U2, 'D-2') });
  const folder = cli(root, 'blueprint', 'move').stdout.match(/blueprint: (.*)/)![1];
  const base = git(root, 'rev-parse', 'blueprint').trim();
  const check = () => cli(root, 'blueprint', 'check', '--base', base);
  assert.equal(check().status, 0, check().stderr);
  // The first push has no commit before it (GitHub sends zeros): the check has nothing to compare.
  assert.match(cli(root, 'blueprint', 'check', '--base', '0'.repeat(40)).stdout, /No earlier commit to compare with/);

  // A person answers D-2, and the agent records the words: fine.
  const said = proposal(U2, 'D-2') + 'answer: { value: b, by: antonio, at: 2026-11-15, recorded_by: claude, said: { lang: en, text: "Option b." } }\n';
  write(folder, { [`decisions/${U2}.yaml`]: said });
  assert.equal(check().status, 0, check().stderr);
  // The same answer with no words of the person.
  write(folder, { [`decisions/${U2}.yaml`]: proposal(U2, 'D-2') + 'answer: { value: b, by: antonio, at: 2026-11-15, recorded_by: claude }\n' });
  assert.match(check().stderr, /D-2 "Proposal D-2": the new answer has no words of the person/);
  // An answer by an agent: validate refuses it, and the check says so too.
  write(folder, { [`decisions/${U2}.yaml`]: proposal(U2, 'D-2') + 'answer: { value: b, by: claude, at: 2026-11-15, said: { lang: en, text: "b" } }\n' });
  assert.match(check().stderr, /claude is an agent/);
  // An old answer is edited, then the decision is removed.
  write(folder, { [`decisions/${U2}.yaml`]: said, [`decisions/${U1}.yaml`]: decision(U1, 'D-1', 'First').replace('value: a', 'value: b') });
  const edited = check();
  assert.equal(edited.status, 1);
  assert.match(edited.stderr, /D-1 "First": the answer changed\. An answer is never edited/);
  rmSync(join(folder, `decisions/${U1}.yaml`));
  assert.match(check().stderr, /D-1 "First": the answered decision was removed/);
});

test('the blueprint commands find the repo from a subfolder: no empty blueprint, the same move, the same check', async () => {
  const files = { ...withAgent, [`.map/decisions/${U1}.yaml`]: decision(U1, 'D-1', 'First') };
  // map blueprint refuses next to decisions in the map, also from a subfolder.
  const a = repo(files);
  const refused = cli(join(a, 'src/ui'), 'blueprint');
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /has 1 decision in \.map\/decisions\//);
  assert.equal(blueprintRev(a), null);
  // map blueprint move and check work from a subfolder as from the root.
  const moved = cli(join(a, 'src/ui'), 'blueprint', 'move');
  assert.equal(moved.status, 0, moved.stderr);
  assert.match(moved.stdout, /Moved 1 decisions/);
  assert.deepEqual((await load(a)).map.decisions.map(d => d.data.id), ['D-1']);
  const base = git(a, 'rev-parse', 'blueprint').trim();
  const folder = moved.stdout.match(/blueprint: (.*)/)![1];
  rmSync(join(folder, `decisions/${U1}.yaml`));
  const check = cli(join(a, 'src/ui'), 'blueprint', 'check', '--base', base);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /D-1 "First": the answered decision was removed/);
});

test('map gate does nothing in a repo with a blueprint, and still fails on an open proposal in a repo with none (D-80)', () => {
  const open = { ...withAgent, [`.map/decisions/${U1}.yaml`]: proposal(U1, 'D-1') };
  const plain = repo(open);
  assert.equal(cli(plain, 'gate').status, 1);
  const moved = repo(open);
  cli(moved, 'blueprint', 'move');
  const run = cli(moved, 'gate');
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /does nothing in a repo with a blueprint.*\(D-80\)/);
});
