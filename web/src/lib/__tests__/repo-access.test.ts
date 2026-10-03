import { afterEach, test } from 'node:test';
import { strict as assert } from 'node:assert';

// `server-only` throws outside a React server build; the module under test is server code, so stub it.
require.cache[require.resolve('server-only')] = { exports: {} } as NodeModule;
const { canUserRead } = require('../github-app') as typeof import('../github-app');

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Answers GitHub calls from `routes` (path → [status, body]) and records the paths asked for. */
function fakeGitHub(routes: Record<string, [number, unknown]>) {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    const path = url.replace('https://api.github.com', '');
    calls.push(path);
    const [status, body] = routes[path] ?? [500, { message: 'unexpected call' }];
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
}

// Each test uses its own repo, so the access cache of one test does not answer for another.
test('repo access - a collaborator with any role can read', async () => {
  fakeGitHub({ '/repos/acme/one/collaborators/ana/permission': [200, { permission: 'read' }] });
  assert.equal(await canUserRead('acme', 'one', 'ana', 't'), true);
});

test('repo access - a login with no role cannot read a private repo', async () => {
  fakeGitHub({
    '/repos/acme/two/collaborators/bob/permission': [404, { message: 'Not Found' }],
    '/repos/acme/two': [200, { private: true }],
  });
  assert.equal(await canUserRead('acme', 'two', 'bob', 't'), false);
});

test('repo access - anyone can read a public repo', async () => {
  fakeGitHub({
    '/repos/acme/three/collaborators/bob/permission': [404, { message: 'Not Found' }],
    '/repos/acme/three': [200, { private: false }],
  });
  assert.equal(await canUserRead('acme', 'three', 'bob', 't'), true);
});

test('repo access - a known visibility skips the repo lookup, and the answer is cached', async () => {
  const calls = fakeGitHub({ '/repos/acme/four/collaborators/bob/permission': [200, { permission: 'none' }] });
  assert.equal(await canUserRead('acme', 'four', 'bob', 't', true), false);
  assert.equal(await canUserRead('Acme', 'Four', 'BOB', 't', true), false);
  assert.deepEqual(calls, ['/repos/acme/four/collaborators/bob/permission']);
});

test('repo access - other GitHub errors throw instead of reading as no access', async () => {
  fakeGitHub({ '/repos/acme/five/collaborators/bob/permission': [403, { message: 'rate limit' }] });
  await assert.rejects(canUserRead('acme', 'five', 'bob', 't'), /permission check error \(403\)/);
});

test('repo access - owner, repo and login are encoded in the path', async () => {
  const calls = fakeGitHub({ '/repos/acme/a%2F..%2Fb/collaborators/bob/permission': [200, { permission: 'write' }] });
  assert.equal(await canUserRead('acme', 'a/../b', 'bob', 't'), true);
  assert.deepEqual(calls, ['/repos/acme/a%2F..%2Fb/collaborators/bob/permission']);
});
