import { describe, test } from 'node:test';
import assert from 'node:assert';
import { isBranchName, resolveBranch } from '../branch-name';

describe('resolveBranch', () => {
  const shas: Record<string, string> = { main: 'm1', preview: 'p1' };
  const lookup = async (b: string) => shas[b] ?? null;

  test('a preview deploy shows its own branch', async () => {
    assert.deepEqual(await resolveBranch(['preview'], 'main', lookup), { branch: 'preview', sha: 'p1' });
  });
  test('a name that is not a branch name is never looked up', async () => {
    const asked: string[] = [];
    const result = await resolveBranch(['../../user'], 'main', async b => (asked.push(b), shas[b] ?? null));
    assert.deepEqual(result, { branch: 'main', sha: 'm1' });
    assert.deepEqual(asked, ['main']);
  });
  test('a branch that was deleted falls back to the default branch', async () => {
    assert.deepEqual(await resolveBranch(['merged'], 'main', lookup), { branch: 'main', sha: 'm1' });
    assert.deepEqual(await resolveBranch([undefined], 'main', lookup), { branch: 'main', sha: 'm1' });
  });
});

test('isBranchName accepts git branch names and rejects path tricks', () => {
  for (const ok of ['main', 'feat/x', 'claude/map-any-branch-c6ae4c', 'v1.2', 'a_b-c']) assert.ok(isBranchName(ok), ok);
  for (const bad of ['', '..', 'a/../b', '../user', '/a', 'a/', '.a', 'a.', 'a//b', 'a b', 'a:b', 'a?b', 'a\\b', 'x.lock', 'a@{1}', 'a/.b']) assert.ok(!isBranchName(bad), bad);
});
