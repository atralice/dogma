import { describe, test, afterEach } from 'node:test';
import assert from 'node:assert';
import { github, githubConditional, GitHubUnavailableError, json } from '../github';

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
    await assert.rejects(github('/zen?x=1', 'token', undefined, 50), (err: Error) =>
      err instanceof GitHubUnavailableError && /GitHub did not answer in 0\.05 s \(\/zen\)/.test(err.message));
    assert.ok(Date.now() - started < 2000);
  });

  test("a caller's own abort passes through unchanged", async () => {
    hangingFetch();
    const controller = new AbortController();
    const call = github('/zen', 'token', { signal: controller.signal }, 10_000);
    controller.abort(new Error('caller gave up'));
    await assert.rejects(call, (err: Error) => !(err instanceof GitHubUnavailableError) && /caller gave up/.test(err.message));
  });

  test('a network failure is GitHub being unavailable', async () => {
    globalThis.fetch = (async () => { throw new TypeError('fetch failed'); }) as typeof fetch;
    await assert.rejects(github('/zen', 'token'), (err: Error) => err instanceof GitHubUnavailableError && /Could not reach GitHub \(\/zen\)/.test(err.message));
  });

  test('passes the response through when GitHub answers', async () => {
    globalThis.fetch = (async () => new Response('ok')) as typeof fetch;
    assert.strictEqual(await (await github('/zen', 'token')).text(), 'ok');
  });
});

describe('json', () => {
  test('a 5xx is GitHub being unavailable; a 4xx is not', async () => {
    await assert.rejects(json(new Response('down', { status: 503 }), 'Repo info'), (err: Error) => err instanceof GitHubUnavailableError && err.message === 'Repo info (503): down');
    await assert.rejects(json(new Response('bad', { status: 401 }), 'Repo info'), (err: Error) => !(err instanceof GitHubUnavailableError) && err.message === 'Repo info (401): bad');
  });
});

describe('json error text', () => {
  test("shows GitHub's message, not the whole body, and keeps it short", async () => {
    await assert.rejects(json(new Response(JSON.stringify({ message: 'Not Found', documentation_url: 'https://docs' }), { status: 404 }), 'Repo info'),
      (err: Error) => err.message === 'Repo info (404): Not Found');
    await assert.rejects(json(new Response('x'.repeat(5000), { status: 400 }), 'Repo info'), (err: Error) => err.message.length < 230);
  });
});

describe('githubConditional', () => {
  test('sends the last ETag and reuses the body on 304; a 404 is null', async () => {
    const seen: Array<string | null> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const etag = new Headers(init?.headers).get('if-none-match');
      seen.push(etag);
      if (url.endsWith('/gone')) return new Response('{}', { status: 404 });
      if (etag === '"v1"') return new Response(null, { status: 304 });
      return new Response(JSON.stringify({ n: 1 }), { status: 200, headers: { etag: '"v1"' } });
    }) as typeof fetch;
    assert.deepStrictEqual(await githubConditional('/thing', 'a', 'Thing'), { n: 1 });
    assert.deepStrictEqual(await githubConditional('/thing', 'a', 'Thing'), { n: 1 });
    // Another token never gets the first token's answer.
    assert.deepStrictEqual(await githubConditional('/thing', 'b', 'Thing'), { n: 1 });
    assert.deepStrictEqual(seen, [null, '"v1"', null]);
    assert.strictEqual(await githubConditional('/gone', 'a', 'Thing'), null);
  });
});
