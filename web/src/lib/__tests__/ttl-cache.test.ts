import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { ttlCache } from '../ttl-cache';

test('ttl cache - a hit does not call again; callers at the same time share one call', async () => {
  const cache = ttlCache<number>();
  let calls = 0;
  const load = async () => ++calls;
  assert.deepEqual(await Promise.all([cache('k', 1000, load), cache('k', 1000, load)]), [1, 1]);
  assert.equal(await cache('k', 1000, load), 1);
  assert.equal(calls, 1);
});

test('ttl cache - an expired entry loads again, and ttl can depend on the value', async () => {
  const cache = ttlCache<boolean>();
  let calls = 0;
  const load = async () => (++calls, false);
  await cache('k', (yes) => (yes ? 1000 : 0), load);
  await new Promise((r) => setTimeout(r, 2));
  await cache('k', (yes) => (yes ? 1000 : 0), load);
  assert.equal(calls, 2);
});

test('ttl cache - a failure is not kept', async () => {
  const cache = ttlCache<number>();
  await assert.rejects(cache('k', 1000, async () => { throw new Error('down'); }));
  assert.equal(await cache('k', 1000, async () => 7), 7);
});

test('ttl cache - past max entries, the oldest goes', async () => {
  const cache = ttlCache<string>(2);
  let calls = 0;
  const load = async () => `v${++calls}`;
  for (const key of ['a', 'b', 'c']) await cache(key, 1000, load);
  assert.equal(await cache('b', 1000, load), 'v2');
  assert.equal(await cache('a', 1000, load), 'v4');
});
