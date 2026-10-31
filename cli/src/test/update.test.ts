import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { latestBuild, parseBuild, staleMessage } from '../update.js';

test('parseBuild reads the build id from `map --version`', () => {
  assert.equal(parseBuild('0.2.0 (build 1a2b3c4d)\n'), '1a2b3c4d');
  assert.equal(parseBuild('0.2.0 (build dev)'), null);
  assert.equal(parseBuild('0.2.0'), null);
});

test('staleMessage warns only for a known, different build; a dev build never warns', () => {
  assert.match(staleMessage('aaaaaaaa', 'bbbbbbbb')!, /differs from the latest on main \(build bbbbbbbb\)/);
  assert.equal(staleMessage('aaaaaaaa', 'aaaaaaaa'), null);
  assert.equal(staleMessage('aaaaaaaa', null), null);
  assert.equal(staleMessage('dev', 'bbbbbbbb'), null);
});

test('latestBuild asks once a day, and a failed ask is cached as unknown', () => {
  const cache = join(mkdtempSync(join(tmpdir(), 'appmap-')), 'latest.json');
  let asked = 0;
  const ask = () => (++asked, 'bbbbbbbb');
  const t0 = 1_000_000_000_000;
  assert.equal(latestBuild(cache, ask, t0), 'bbbbbbbb');
  assert.equal(latestBuild(cache, ask, t0 + 3600_000), 'bbbbbbbb');
  assert.equal(asked, 1, 'a fresh cache is not asked again');
  assert.equal(latestBuild(cache, ask, t0 + 25 * 3600_000), 'bbbbbbbb');
  assert.equal(asked, 2, 'an old cache is asked again');
  writeFileSync(cache, JSON.stringify({ at: 0, build: 'x' }));
  assert.equal(latestBuild(cache, () => { throw new Error('offline'); }, t0), null);
  assert.equal(JSON.parse(readFileSync(cache, 'utf-8')).build, null);
});
