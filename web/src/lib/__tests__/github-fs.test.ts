import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert';
import { GitHubFS } from '../github-fs';
import { fakeGitRepo } from './fake-git';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const fsAt = (repo: string, ref: string) => new GitHubFS({ owner: 'test', repo, ref, token: 'test-token' });

describe('GitHubFS', () => {
  it('lists the files of a folder, as a disk does, and directories and files exist', async () => {
    fakeGitRepo('test', 'one', 'c1', {
      'appmap.yaml': 'schema_version: 5',
      'surfaces/core.yaml': 'id: core',
      'surfaces/api.yml': 'id: api',
      'surfaces/README.md': 'notes',
      'surfaces/old/x.yaml': 'id: x',
      'prompts/ticket.md': 'Do {{ticket}}',
    });
    const fs = fsAt('one', 'c1');
    // The loader picks the kind it reads: YAML for the map, Markdown for the prompt templates (D-149-1).
    assert.deepStrictEqual((await fs.readDir('.map/surfaces')).sort(), ['README.md', 'api.yml', 'core.yaml']);
    assert.deepStrictEqual(await fs.readDir('.map/prompts'), ['ticket.md']);
    assert.ok(await fs.exists('.map/surfaces'));
    assert.ok(await fs.exists('.map/appmap.yaml'));
    assert.strictEqual(await fs.exists('.map/nonexistent'), false);
    assert.strictEqual(await fs.readFile('.map/appmap.yaml'), 'schema_version: 5');
    assert.strictEqual(await fs.readFile('.map/missing.yaml'), null);
  });

  it('a repo without .map/ reads as empty', async () => {
    fakeGitRepo('test', 'two', 'c1', null);
    const fs = fsAt('two', 'c1');
    assert.strictEqual(await fs.readFile('.map/appmap.yaml'), null);
    assert.deepStrictEqual(await fs.readDir('.map/surfaces'), []);
  });

  it('lists once, and a new commit fetches only the blobs it changed', async () => {
    const calls = fakeGitRepo('test', 'three', 'c1', { 'a.yaml': 'a: 1', 'b.yaml': 'b: 1' });
    const first = fsAt('three', 'c1');
    await Promise.all([first.readFile('.map/a.yaml'), first.readFile('.map/b.yaml'), first.readDir('.map')]);
    assert.strictEqual(calls.length, 4); // top tree, .map tree, two blobs

    const next = fakeGitRepo('test', 'three', 'c2', { 'a.yaml': 'a: 1', 'b.yaml': 'b: 2' });
    const second = fsAt('three', 'c2');
    assert.strictEqual(await second.readFile('.map/a.yaml'), 'a: 1');
    assert.strictEqual(await second.readFile('.map/b.yaml'), 'b: 2');
    assert.strictEqual(next.filter((p) => p.includes('/blobs/')).length, 1);
  });

  it('an empty repo (409 from GitHub) reads as empty', async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({ message: 'Git Repository is empty.' }), { status: 409 })) as typeof fetch;
    assert.strictEqual(await fsAt('five', 'main').readFile('.map/appmap.yaml'), null);
  });

  it('auth errors throw instead of reading as an empty map', async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 })) as typeof fetch;
    await assert.rejects(fsAt('four', 'c1').readFile('.map/appmap.yaml'), /401\): Bad credentials/);
  });
});
