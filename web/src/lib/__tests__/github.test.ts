import { describe, test, afterEach } from 'node:test';
import assert from 'node:assert';
import { github } from '../github';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

/**
 * A fetch that never answers, like GitHub during an outage, but still honors its abort signal.
 * `AbortSignal.timeout` does not keep the process alive, so a ref'd timer stands in for the open socket.
 */
function hangingFetch() {
  globalThis.fetch = ((_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
    const socket = setTimeout(() => {}, 60_000);
    init?.signal?.addEventListener('abort', () => { clearTimeout(socket); reject(init.signal!.reason); });
  })) as typeof fetch;
}

describe('github', () => {
  test('rejects with a readable error when GitHub does not answer in time', async () => {
    hangingFetch();
    const started = Date.now();
    await assert.rejects(github('/zen?x=1', 'token', undefined, 50), /GitHub did not answer in 0\.05 s \(\/zen\)/);
    assert.ok(Date.now() - started < 2000);
  });

  test("a caller's own abort passes through unchanged", async () => {
    hangingFetch();
    const controller = new AbortController();
    const call = github('/zen', 'token', { signal: controller.signal }, 10_000);
    controller.abort(new Error('caller gave up'));
    await assert.rejects(call, /caller gave up/);
  });

  test('passes the response through when GitHub answers', async () => {
    globalThis.fetch = (async () => new Response('ok')) as typeof fetch;
    assert.strictEqual(await (await github('/zen', 'token')).text(), 'ok');
  });
});
