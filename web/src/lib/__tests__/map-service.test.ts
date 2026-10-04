import { afterEach, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { loadMapFromGitHub } from '../map-service';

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

test('map service - a page view with nothing changed costs one conditional call', async () => {
  const cold = fakeRepo('c1');
  const first = await loadMapFromGitHub('acme', 'app', 't');
  assert.equal(first.map.config.name, 'app');
  assert.equal(first.sha, 'c1');
  assert.equal(cold.length, 5); // repo, ref, top tree, .map tree, blob

  const warm = fakeRepo('c1');
  assert.equal(await loadMapFromGitHub('acme', 'app', 't'), first);
  assert.deepEqual(warm, ['/repos/acme/app/git/ref/heads/main']);
});
