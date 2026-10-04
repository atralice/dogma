import { afterEach, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { branchSha } from '../branches';
import { defaultBranchOf, loadMapAt } from '../map-service';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

/** A repo whose main branch is at `sha`, with a one-file map. The ref answers 304 to its own ETag. */
function fakeRepo(sha: string) {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const path = url.replace('https://api.github.com', '');
    calls.push(path);
    const reply = (body: unknown, headers?: Record<string, string>) => new Response(JSON.stringify(body), { status: 200, headers });
    if (path === '/repos/acme/app') return reply({ default_branch: 'main' });
    if (path === '/repos/acme/app/git/ref/heads/main') {
      return new Headers(init?.headers).get('if-none-match') === `"${sha}"` ? new Response(null, { status: 304 }) : reply({ object: { sha } }, { etag: `"${sha}"` });
    }
    if (path === `/repos/acme/app/git/trees/${sha}`) return reply({ tree: [{ path: '.map', type: 'tree', sha: 'm' }] });
    if (path === '/repos/acme/app/git/trees/m?recursive=1') return reply({ truncated: false, tree: [{ path: 'appmap.yaml', type: 'blob', sha: 'b1' }] });
    if (path === '/repos/acme/app/git/blobs/b1') return reply({ content: Buffer.from('schema_version: 4\nname: app\n').toString('base64') });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return calls;
}

/** What a page view asks for: the default branch, its head, and the map at that head. (The branch cookie needs a request.) */
async function pageView() {
  const branch = await defaultBranchOf('acme', 'app', 't');
  const sha = await branchSha('acme', 'app', branch, 't');
  return { sha, ...(await loadMapAt('acme', 'app', 't', branch, sha)) };
}

test('map service - a page view with nothing changed costs one conditional call', async () => {
  const cold = fakeRepo('c1');
  const first = await pageView();
  assert.equal(first.map.config.name, 'app');
  assert.equal(first.sha, 'c1');
  assert.equal(cold.length, 5); // repo, ref, top tree, .map tree, blob

  const warm = fakeRepo('c1');
  assert.equal((await pageView()).map, first.map);
  assert.deepEqual(warm, ['/repos/acme/app/git/ref/heads/main']);
});

test('map service - a new commit fetches the ref, the trees and only the changed files', async () => {
  fakeRepo('c1');
  await pageView();
  const next = fakeRepo('c2');
  assert.equal((await pageView()).sha, 'c2');
  assert.deepEqual(next, ['/repos/acme/app/git/ref/heads/main', '/repos/acme/app/git/trees/c2', '/repos/acme/app/git/trees/m?recursive=1']);
});
