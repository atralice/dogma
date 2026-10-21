import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { approvalLines, loadMap, type AppMap } from '@appmap/core';
import { load } from '../cli-adapter.js';
import { GitFS, changedFiles } from '../git-fs.js';

type Files = Record<string, string>;
const cliPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.js');

function write(root: string, files: Files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}
const repo = (files: Files) => {
  const root = mkdtempSync(join(tmpdir(), 'appmap-approval-'));
  write(root, files);
  return root;
};

const mapFiles = (stakeholder = 'agos', extra: Files = {}): Files => ({
  '.map/appmap.yaml': `schema_version: 5
name: bloc
people:
  - { id: antonio, name: Antonio, role: Developer, github: atralice }
  - { id: agos, name: Agos, role: Owner }
  - { id: claude, name: Claude, role: Coding agent, agent: true }
`,
  '.map/modules/billing.yaml': 'id: billing\ntitle: Billing library\npaths: [src/lib/billing/**]\n',
  '.map/modules/ui.yaml': 'id: ui\ntitle: UI kit\npaths: [src/ui/**]\n',
  '.map/control.yaml': `developer: antonio\nstakeholder: ${stakeholder}\ncritical:\n  - { subject: module:billing, decides: stakeholder, by: agos, at: 2026-10-05 }\n`,
  ...extra,
});
const mapOf = async (files: Files): Promise<AppMap> => (await load(repo(files))).map;

const U = '96969696-9696-4969-8969-969696969696';
const decision = (extra = '') => ({
  [`.map/decisions/${U}.yaml`]: `uid: ${U}
id: D-96-4
title: Fee first
question: { type: noul, instructions: Do members see the fee before they pay? }
scope: module:billing
raised_in: https://github.com/x/y/issues/96
proposed: { value: "yes", by: claude, at: "2026-10-07", why: Members asked for it. }
${extra}`,
});

test('approval - a change outside her parts never needs her', async () => {
  const base = await mapOf(mapFiles());
  assert.deepEqual(approvalLines(base, base, ['src/ui/button.tsx', 'README.md']), []);
});

test('approval - a change in her part needs a decision that she decides; her answer is the approval', async () => {
  const base = await mapOf(mapFiles());
  const [line] = approvalLines(base, base, ['src/lib/billing/fees.ts']);
  assert.match(line, /changes Billing library, which Agos decides, but it has no decision that Agos decides\. .* Agos answers it in AppMap\./);
  assert.deepEqual(approvalLines(base, await mapOf(mapFiles('agos', decision())), ['src/lib/billing/fees.ts']), []);
});

test('approval - one person in both roles: no check, their review is the approval', async () => {
  const base = await mapOf(mapFiles('antonio'));
  assert.deepEqual(approvalLines(base, base, ['src/lib/billing/fees.ts']), []);
});

test('approval - the base map says what her parts are: a branch cannot take control away from her (D-96-1)', async () => {
  const base = await mapOf(mapFiles());
  const run = async (control: string) => approvalLines(base, await mapOf(mapFiles('agos', { '.map/control.yaml': control })), ['.map/control.yaml', 'src/lib/billing/fees.ts']);
  assert.match((await run('developer: antonio\nstakeholder: agos\ncritical: []\n'))[0], /changes Billing library/);
  assert.match((await run('developer: antonio\nstakeholder: antonio\ncritical:\n  - { subject: module:billing, decides: stakeholder, by: agos, at: 2026-10-05 }\n'))[0], /changes Billing library and changes who decides what/);
  // Only control.yaml changes: a weaker mark is still her part.
  const weaker = await mapOf(mapFiles('agos', { '.map/control.yaml': 'developer: antonio\nstakeholder: agos\ncritical:\n  - { subject: module:billing, decides: developer, by: antonio, at: 2026-10-07 }\n' }));
  assert.match(approvalLines(base, weaker, ['.map/control.yaml'])[0], /changes Billing library/);
  // More control for her does not wait on her.
  const more = await mapOf(mapFiles('agos', { '.map/control.yaml': 'developer: antonio\nstakeholder: agos\ncritical:\n  - { subject: module:billing, decides: off-limits, by: agos, at: 2026-10-05 }\n  - { subject: module:ui, decides: stakeholder, by: antonio, at: 2026-10-07 }\n' }));
  assert.deepEqual(approvalLines(base, more, ['.map/control.yaml']), []);
});

test('approval - removing her decision needs her; naming another assignee does not take a decision from her', async () => {
  const answered = decision('answer: { value: "yes", by: agos, at: "2026-10-07" }\n');
  const base = await mapOf(mapFiles('agos', answered));
  assert.match(approvalLines(base, await mapOf(mapFiles()), [`.map/decisions/${U}.yaml`])[0], /removes D-96-4/);
  // A new decision in her part that names the developer is still hers, so it counts for her part.
  const plain = await mapOf(mapFiles());
  assert.deepEqual(approvalLines(plain, await mapOf(mapFiles('agos', decision('assignee: antonio\n'))), ['src/lib/billing/fees.ts']), []);
});

test('approval gate - map gate --base reads the base map from git and the changes from git diff', async () => {
  const root = repo(mapFiles());
  const git = (...a: string[]) => execFileSync('git', ['-C', root, '-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { stdio: 'ignore' });
  git('init', '-q');
  git('add', '.');
  git('commit', '-qm', 'base');
  // The branch removes her mark and changes billing: the base map still says billing is hers.
  write(root, { 'src/lib/billing/fees.ts': 'x', '.map/control.yaml': 'developer: antonio\nstakeholder: agos\ncritical: []\n' });
  git('add', '.');
  git('commit', '-qm', 'branch');
  assert.equal((await loadMap(new GitFS(root, 'HEAD^1'), '.map')).control.critical?.length, 1);
  assert.deepEqual(changedFiles(root, 'HEAD^1').sort(), ['.map/control.yaml', 'src/lib/billing/fees.ts']);
  const run = (...args: string[]) => spawnSync('node', [cliPath, 'gate', ...args], { cwd: root, encoding: 'utf8' });
  const failed = run('--base', 'HEAD^1');
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /changes Billing library, which Agos decides/);
  // Without --base (a run by hand), only the proposals count.
  assert.equal(run().status, 0);
  // A base commit that the checkout lacks (a shallow clone) fails, not passes.
  const missing = run('--base', '0123456789abcdef0123456789abcdef01234567');
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /does not load .*fetch-depth: 2/);
  // A base with no map has no parts of hers: the pull request that adds the map passes.
  const empty = execFileSync('git', ['-C', root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit-tree', '4b825dc642cb6eb9a060e54bf8d69288fbee4904', '-m', 'no map'], { encoding: 'utf8' }).trim();
  assert.equal(run('--base', empty).status, 0);
  // A base whose .map/ lost its appmap.yaml is a broken map: it still fails.
  const index = join(root, '.git', 'half-index');
  const g = (...a: string[]) => execFileSync('git', ['-C', root, '-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { encoding: 'utf8', env: { ...process.env, GIT_INDEX_FILE: index } }).trim();
  g('read-tree', 'HEAD');
  g('rm', '-q', '--cached', '.map/appmap.yaml');
  const half = g('commit-tree', g('write-tree'), '-m', 'half map');
  assert.equal(run('--base', half).status, 1);
  // The loader tells the two apart: no map at all, or a map that lost a file.
  assert.equal((await loadMap(new GitFS(root, empty), '.map')).missing, true);
  assert.equal((await loadMap(new GitFS(root, half), '.map')).missing, undefined);
  // With her decision on the branch, the change passes the check; its open proposal then waits for her answer.
  write(root, decision());
  git('add', '.');
  git('commit', '-qm', 'decision');
  const withDecision = run('--base', 'HEAD~2');
  assert.doesNotMatch(withDecision.stderr, /which Agos decides/);
  assert.match(withDecision.stderr, /D-96-4 Fee first is a proposal by Claude with no answer/);
  // The branch named the developer, so he answers it himself: that is not her approval.
  write(root, decision('answer: { value: "yes", by: antonio, at: "2026-10-07" }\n'));
  git('add', '.');
  git('commit', '-qm', 'answer');
  const self = run('--base', 'HEAD~3');
  assert.equal(self.status, 1);
  assert.match(self.stderr, /D-96-4 Fee first has an answer by Antonio, but Agos decides it\. Only Agos answers it, in AppMap\./);
  // Her answer passes.
  write(root, decision('answer: { value: "yes", by: agos, at: "2026-10-07" }\n'));
  git('add', '.');
  git('commit', '-qm', 'her answer');
  assert.equal(run('--base', 'HEAD~4').status, 0);
});
