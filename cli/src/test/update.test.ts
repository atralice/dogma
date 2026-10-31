import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBuild } from '../update.js';

test('parseBuild reads the build id from `map --version`', () => {
  assert.equal(parseBuild('0.2.0 (build 1a2b3c4d)\n'), '1a2b3c4d');
  assert.equal(parseBuild('0.2.0 (build dev)'), null);
  assert.equal(parseBuild('0.2.0'), null);
});
