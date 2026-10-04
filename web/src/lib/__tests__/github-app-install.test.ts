import { afterEach, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { generateKeyPairSync } from 'crypto';

// App credentials are read when the module loads, so they are set before it is required. Each test file runs in its own process.
process.env.GITHUB_AUTH_MODE = 'app';
process.env.GITHUB_APP_ID = '1';
process.env.GITHUB_APP_PRIVATE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const { isRepoInInstallation, createAppInstallationToken } = require('../github-app') as typeof import('../github-app');

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function fakeApp() {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    const path = url.replace('https://api.github.com', '');
    calls.push(path);
    if (path === '/repos/acme/app/installation') return new Response(JSON.stringify({ id: 7 }), { status: 200 });
    if (path === '/app/installations/7/access_tokens') return new Response(JSON.stringify({ token: 'ghs_x' }), { status: 201 });
    return new Response('{"message":"Not Found"}', { status: 404 });
  }) as typeof fetch;
  return calls;
}

test('app installation - one lookup per repo, cached, and no listing of every installation', async () => {
  const calls = fakeApp();
  assert.equal(await isRepoInInstallation('acme', 'app'), true);
  assert.equal(await createAppInstallationToken('Acme', 'App'), 'ghs_x');
  assert.equal(await createAppInstallationToken('acme', 'app'), 'ghs_x');
  assert.deepEqual(calls, ['/repos/acme/app/installation', '/app/installations/7/access_tokens']);
});

test('app installation - a repo without the App is not in the installation', async () => {
  fakeApp();
  assert.equal(await isRepoInInstallation('acme', 'secret'), false);
  await assert.rejects(createAppInstallationToken('acme', 'secret'), /No GitHub App installation found for acme\/secret/);
});
