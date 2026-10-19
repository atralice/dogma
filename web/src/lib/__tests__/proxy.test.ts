import { test } from 'node:test';
import assert from 'node:assert';
import { NextRequest } from 'next/server';
import { proxy } from '../../proxy';

test('proxy - the request goes on with its path for sign-in; ?branch= is for the decision page only (D-179-1)', () => {
  const res = proxy(new NextRequest('https://appmap.test/r/atralice/appmap/decisions/abc?branch=feat%2Fx'));
  assert.equal(res.headers.get('location'), null, 'no redirect');
  assert.equal(res.cookies.get('appmap-branch'), undefined, 'no branch cookie');
  assert.equal(res.headers.get('x-middleware-request-x-pathname'), '/r/atralice/appmap/decisions/abc?branch=feat%2Fx');
});
