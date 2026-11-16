import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert';
import { createHash } from 'crypto';
import { loadRepoMap } from '../github-fs';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

type Tree = Record<string, string>;
const sha = (text: string) => createHash('sha1').update(text).digest('hex');

/** A fake of the GitHub Git data API: each ref has one top folder with files. A ref with no entry is a 404. */
function fakeRefs(repo: string, refs: Record<string, { folder: string; files: Tree }>) {
  const base = `/repos/test/${repo}/git`;
  const routes = new Map<string, unknown>();
  for (const [ref, { folder, files }] of Object.entries(refs)) {
    routes.set(`${base}/trees/${ref}`, { tree: [{ path: folder, type: 'tree', sha: `${folder}-${ref}` }] });
    routes.set(`${base}/trees/${folder}-${ref}?recursive=1`, { truncated: false, tree: Object.entries(files).map(([path, text]) => ({ path, type: 'blob', sha: sha(text) })) });
    for (const text of Object.values(files)) routes.set(`${base}/blobs/${sha(text)}`, { content: Buffer.from(text).toString('base64') });
  }
  globalThis.fetch = (async (url: string) => {
    const body = routes.get(url.replace('https://api.github.com', ''));
    return new Response(JSON.stringify(body ?? { message: 'Not Found' }), { status: body ? 200 : 404 });
  }) as typeof fetch;
}

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const decision = (uid: string, id: string, title: string) =>
  `uid: ${uid}\nid: ${id}\ntitle: ${title}\nscope: global\nquestion: { type: choice, instructions: Select one., criteria: { a: A., b: B. } }\nanswer: { value: a, by: antonio, at: 2026-11-15 }\n`;
const config = 'schema_version: 5\nname: app\npeople:\n  - { id: antonio, name: Antonio, role: Developer }\n';
const load = (repo: string) => loadRepoMap({ owner: 'test', repo, ref: 'c1', token: 't' });

describe('the map of a repo with a blueprint (D-78)', () => {
  it('with no mark, the decisions come from the map of the commit, as before', async () => {
    fakeRefs('plain', { c1: { folder: '.map', files: { 'appmap.yaml': config, [`decisions/${U1}.yaml`]: decision(U1, 'D-1', 'In the map') } } });
    const map = await load('plain');
    assert.deepStrictEqual(map.decisions.map(d => d.data.title), ['In the map']);
    assert.strictEqual(map.blueprint, undefined);
    assert.deepStrictEqual(map.errors, []);
  });

  it('with the mark, the decisions come from the blueprint branch, for any commit of the code', async () => {
    fakeRefs('marked', {
      c1: { folder: '.map', files: { 'appmap.yaml': `${config}decisions: blueprint\n` } },
      blueprint: { folder: 'decisions', files: { [`${U1}.yaml`]: decision(U1, 'D-1', 'On the blueprint'), [`${U2}.yaml`]: decision(U2, 'D-2', 'Second'), '.gitkeep': '' } },
    });
    const map = await load('marked');
    assert.deepStrictEqual(map.decisions.map(d => d.data.title), ['On the blueprint', 'Second']);
    assert.strictEqual(map.blueprint, true);
    assert.deepStrictEqual(map.errors, []);
  });

  it('with the mark and no blueprint branch, the map does not load: it never reads as no decisions', async () => {
    fakeRefs('missing', { c1: { folder: '.map', files: { 'appmap.yaml': `${config}decisions: blueprint\n` } } });
    const map = await load('missing');
    assert.deepStrictEqual(map.decisions, []);
    const fatal = map.errors.filter(e => e.fatal);
    assert.strictEqual(fatal.length, 1);
    assert.match(fatal[0].error, /blueprint branch.*no decisions folder/);
  });
});
