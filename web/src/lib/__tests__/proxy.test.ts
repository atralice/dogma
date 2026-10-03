import { describe, test } from 'node:test';
import assert from 'node:assert';
import { NextRequest } from 'next/server';
import { proxy } from '../../proxy';

describe('proxy: ?branch= picks the branch for one repo', () => {
  test('sets the cookie for the repo path and drops the parameter', () => {
    const res = proxy(new NextRequest('https://appmap.test/r/atralice/appmap/map?branch=feat%2Fx&tab=1'));
    assert.equal(res.status, 307);
    assert.equal(res.headers.get('location'), 'https://appmap.test/r/atralice/appmap/map?tab=1');
    const cookie = res.cookies.get('appmap-branch');
    assert.equal(cookie?.value, 'feat/x');
    assert.equal(cookie?.path, '/r/atralice/appmap');
  });
  test('switching back to main is a branch pick too', () => {
    const res = proxy(new NextRequest('https://appmap.test/r/atralice/appmap?branch=main'));
    assert.equal(res.headers.get('location'), 'https://appmap.test/r/atralice/appmap');
    assert.equal(res.cookies.get('appmap-branch')?.value, 'main');
  });
  test('a name that is not a branch name sets no cookie', () => {
    for (const bad of ['../../../../user', 'a/../b', '/x', 'x.', 'a b', 'a~1', '']) {
      const res = proxy(new NextRequest(`https://appmap.test/r/atralice/appmap?branch=${encodeURIComponent(bad)}`));
      assert.equal(res.headers.get('location'), 'https://appmap.test/r/atralice/appmap', bad);
      assert.equal(res.cookies.get('appmap-branch'), undefined, bad);
    }
  });
  test('without the parameter, the request goes on with its path for sign-in', () => {
    const res = proxy(new NextRequest('https://appmap.test/r/atralice/appmap/map'));
    assert.equal(res.headers.get('location'), null);
    assert.equal(res.cookies.get('appmap-branch'), undefined);
  });
});
