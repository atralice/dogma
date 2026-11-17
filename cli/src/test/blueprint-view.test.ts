import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import yaml from 'js-yaml';
import type { Decision } from '@appmap/core';
import { load } from '../cli-adapter.js';
import { answerProblems } from '../blueprint.js';
import { decisionIds, decisionsData, parsePlan, planStatus, plansData, pullsByPlan, writeAnswer, type PlanPull } from '../blueprint-view.js';
import { sameOrigin } from '../dev.js';

// saveBlueprint commits in this process: git needs a name.
Object.assign(process.env, { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' });

type Files = Record<string, string>;
const cliPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.js');
const write = (root: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
};
const git = (root: string, ...args: string[]) =>
  execFileSync('git', ['-C', root, '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const cli = (root: string, ...args: string[]) => spawnSync('node', [cliPath, ...args], { cwd: root, encoding: 'utf8' });

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const proposalFile = (uid: string, id: string, hard: boolean) => `uid: ${uid}
id: ${id}
title: Proposal ${id}
scope: module:ui
question:
  type: choice
  instructions: Select one.
  criteria: { a: Option a., b: Option b., c: Option c. }
proposed: { value: a, by: claude, at: 2026-11-15, why: It is simpler. }
options:
  a: { gain: G, risk: R, example: E, reverse: { cost: ${hard ? 'hard' : 'easy'}, why: W } }
refused:
  - { value: c, why: No., by: antonio, at: 2026-11-14 }
`;
const mapFiles: Files = {
  '.map/appmap.yaml': 'schema_version: 5\nname: app\npeople:\n  - { id: antonio, name: Antonio, role: Developer, github: toni }\n  - { id: claude, name: Claude, role: Coding agent, agent: true, github: claude-bot }\n',
  '.map/modules/ui.yaml': 'id: ui\ntitle: UI kit\npaths: [src/ui/**]\n',
  '.map/control.yaml': 'developer: antonio\n',
  'src/ui/a.ts': 'export const a = 1;\n',
};

/** A repo with a bare remote, and a blueprint folder with two proposals (D-1 hard, D-2 easy) and one plan. */
function blueprintRepo(): { root: string; remote: string; folder: string } {
  const root = mkdtempSync(join(tmpdir(), 'appmap-view-'));
  git(root, 'init', '-q', '-b', 'main');
  write(root, mapFiles);
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'main');
  const remote = mkdtempSync(join(tmpdir(), 'appmap-view-remote-'));
  git(remote, 'init', '-q', '--bare', '-b', 'main');
  git(root, 'remote', 'add', 'origin', remote);
  git(root, 'push', '-q', 'origin', 'main');
  const started = cli(root, 'blueprint');
  assert.equal(started.status, 0, started.stderr);
  const folder = started.stdout.trim().split('\n').pop()!;
  write(folder, {
    [`decisions/${U1}.yaml`]: proposalFile(U1, 'D-1', true),
    [`decisions/${U2}.yaml`]: proposalFile(U2, 'D-2', false),
    'plans/007-search.md': '# Plan 7: Search the decisions\n\n- **Depends on**: none\n\nIt needs D-2. D-14 and D-145-4 are not its decisions.\n',
  });
  assert.equal(cli(root, 'blueprint', 'save', 'Fixtures').status, 0);
  return { root, remote, folder };
}

const pr = (number: number, state: PlanPull['state'], body: string) => ({ number, state, url: `u${number}`, title: `t${number}`, body });

test('plan status: from the pull requests that name the plan; a closed one with no merge does not count; Abandoned wins', () => {
  const by = pullsByPlan([
    pr(1, 'merged', 'Plan: 007-search'),
    pr(2, 'open', 'Text\nPlan: `007-search.md`\nMore'),
    pr(3, 'closed', 'Plan: 008-other'),
    pr(4, 'merged', 'The words Plan: 009 in a sentence do not count.'),
  ]);
  assert.deepEqual([...by.keys()].sort(), ['007-search', '008-other']);
  assert.equal(planStatus(false, by.get('007-search')!), 'in work');
  assert.equal(planStatus(false, [by.get('007-search')![0]]), 'shipped');
  assert.equal(planStatus(false, by.get('008-other')!), 'not started');
  assert.equal(planStatus(false, []), 'not started');
  assert.equal(planStatus(true, by.get('007-search')!), 'abandoned');
  // With no pull request state, the status is unknown: never "not started".
  assert.equal(planStatus(false, null), 'unknown');
});

test('a plan names its decisions as whole ids: D-14 is not found inside D-145-4', () => {
  assert.deepEqual(decisionIds('See D-14, D-145-4 and D-ENG-12-1. Not XD-3 or D-9x.'), ['D-14', 'D-145-4', 'D-ENG-12-1']);
  const p = parsePlan('112-ledger', '# Plan 112: Payments are a ledger\n\n- **Depends on**: 003\nAbandoned: The bank does it.\n');
  assert.deepEqual([p.number, p.title, p.dependsOn, p.abandoned], ['112', 'Payments are a ledger', '003', 'The bank does it.']);
});

test('the Decisions page lists the proposal that the merge waits for first, and links each proposal to its plan', async () => {
  const { root } = blueprintRepo();
  const { map } = await load(root);
  const data = decisionsData(map, root);
  assert.equal(data.writable, true);
  assert.deepEqual(data.open.map(d => [d.id, d.waits]), [['D-1', true], ['D-2', false]]);
  assert.deepEqual(data.open[1].plans, ['007-search']);
  assert.deepEqual(data.open[0].refused, ['c']);
  const [plan] = plansData(map, root, null);
  assert.deepEqual([plan.number, plan.status, plan.decisions.map(d => d.id)], ['7', 'unknown', ['D-2', 'D-14', 'D-145-4']]);
});

test('an answer from the view is pushed at once, keeps the file, and passes the blueprint check (D-81)', async () => {
  const { root, remote, folder } = blueprintRepo();
  const { map } = await load(root);
  const before = map.decisions.map(d => d.data);
  const file = join(folder, 'decisions', `${U2}.yaml`);
  const text = readFileSync(file, 'utf8');

  const out = writeAnswer(map, root, { uid: U2, value: 'b', text: 'B is clearer for the stakeholder.', lang: 'en' }, { id: 'antonio' }, '2026-11-17');
  assert.match(out, /Saved to the blueprint branch/);
  // The view adds lines at the end: the text before them does not change.
  const now = readFileSync(file, 'utf8');
  assert.ok(now.startsWith(text));
  const pushed = yaml.load(git(remote, 'show', `blueprint:decisions/${U2}.yaml`)) as Decision;
  assert.deepEqual(pushed.answer, { value: 'b', by: 'antonio', at: '2026-11-17', said: { lang: 'en', text: 'B is clearer for the stakeholder.' } });
  const after = (await load(root)).map.decisions.map(d => d.data);
  assert.deepEqual(answerProblems(before, after, id => id === 'claude'), []);

  // An answer is never changed.
  assert.throws(() => writeAnswer(map, root, { uid: U2, value: 'a', text: 'Changed my mind.', lang: 'en' }, { id: 'antonio' }, '2026-11-17'), /has an answer already/);
});

test('the view refuses an answer by an agent, with no person, with no words, or with a refused or unknown option', async () => {
  const { root, folder } = blueprintRepo();
  const { map } = await load(root);
  const ok = { uid: U1, value: 'b', text: 'Fine.', lang: 'en' };
  assert.throws(() => writeAnswer(map, root, ok, null, '2026-11-17'), /not a person/);
  assert.throws(() => writeAnswer(map, root, ok, { id: 'claude' }, '2026-11-17'), /Only a person answers/);
  assert.throws(() => writeAnswer(map, root, { ...ok, text: '  ' }, { id: 'antonio' }, '2026-11-17'), /Write your words/);
  assert.throws(() => writeAnswer(map, root, { ...ok, value: 'c' }, { id: 'antonio' }, '2026-11-17'), /was refused/);
  assert.throws(() => writeAnswer(map, root, { ...ok, value: 'z' }, { id: 'antonio' }, '2026-11-17'), /not an option/);
  // Nothing was written.
  assert.doesNotMatch(readFileSync(join(folder, 'decisions', `${U1}.yaml`), 'utf8'), /^answer:/m);
});

test('only a page of the server itself can send an answer', () => {
  assert.equal(sameOrigin('http://localhost:6006', 'localhost:6006'), true);
  assert.equal(sameOrigin('https://evil.example', 'localhost:6006'), false);
  assert.equal(sameOrigin(undefined, 'localhost:6006'), false);
  assert.equal(sameOrigin('null', 'localhost:6006'), false);
  assert.equal(sameOrigin('http://127.0.0.1:6006', '127.0.0.1:6006'), true);
  // A site whose own name points at this computer: the origin and the host match, and it is still refused.
  assert.equal(sameOrigin('http://evil.example:6006', 'evil.example:6006'), false);
});

test('an answer that cannot leave the computer says so, and the answer stays in the blueprint folder', async () => {
  const { root, folder } = blueprintRepo();
  const { map } = await load(root);
  git(folder, 'remote', 'set-url', 'origin', join(tmpdir(), 'appmap-no-such-remote'));
  assert.throws(
    () => writeAnswer(map, root, { uid: U2, value: 'b', text: 'B.', lang: 'en' }, { id: 'antonio' }, '2026-11-17'),
    /did not leave this computer.*map blueprint save/s,
  );
  assert.match(readFileSync(join(folder, 'decisions', `${U2}.yaml`), 'utf8'), /^answer:/m);
});
