import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { latestBuild, parseBuild } from '../update.js';

test('parseBuild reads the build id from `map --version`', () => {
  assert.equal(parseBuild('0.2.0 (build 1a2b3c4d)\n'), '1a2b3c4d');
  assert.equal(parseBuild('0.2.0 (build dev)'), null);
  assert.equal(parseBuild('0.2.0'), null);
});

test('latestBuild asks once a day, and a failed ask is cached as unknown', () => {
  const cache = join(mkdtempSync(join(tmpdir(), 'appmap-')), 'latest.json');
  let asked = 0;
  const ask = () => (++asked, 'bbbbbbbb');
  assert.equal(latestBuild(cache, ask), 'bbbbbbbb');
  assert.equal(latestBuild(cache, ask), 'bbbbbbbb');
  assert.equal(asked, 1, 'a fresh cache is not asked again');
  writeFileSync(cache, JSON.stringify({ at: Date.now() - 25 * 3600_000, build: 'x' }));
  assert.equal(latestBuild(cache, ask), 'bbbbbbbb');
  assert.equal(asked, 2, 'an old cache is asked again');
  writeFileSync(cache, JSON.stringify({ at: 0, build: 'x' }));
  assert.equal(latestBuild(cache, () => { throw new Error('offline'); }), null);
  assert.equal(JSON.parse(readFileSync(cache, 'utf-8')).build, null);
});
