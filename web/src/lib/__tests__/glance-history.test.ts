import { describe, test } from 'node:test';
import assert from 'node:assert';
import { loadMap } from '@appmap/core';
import { buildGlanceHistory, HISTORY_POINTS, treeFS, type MapSnapshot } from '../glance-history';

const commit = (files: Record<string, string>) => treeFS(Object.keys(files), async path => files[path] ?? null);

const mapFiles = (features: string[]) => ({
  '.map/appmap.yaml': 'schema_version: 4\nname: T\n',
  '.map/surfaces/s.yaml': 'id: s\ntitle: S\nwhat: S\n',
  ...Object.fromEntries(features.map(id => [`.map/features/${id}.yaml`, `id: ${id}\nsurface: s\ntitle: ${id}\nwhat: ${id}\n`])),
});

const snap = async (sha: string, at: string, features: string[]): Promise<MapSnapshot> => ({
  sha,
  at,
  map: await loadMap(commit(mapFiles(features)), '.map'),
});

describe('treeFS', () => {
  const fs = commit({ '.map/appmap.yaml': 'a', '.map/features/x.yaml': 'x', '.map/features/deep/y.yaml': 'y' });

  test('readDir lists direct child files only', async () => {
    assert.deepStrictEqual(await fs.readDir('.map/features'), ['x.yaml']);
    assert.deepStrictEqual(await fs.readDir('.map/zones'), []);
  });

  test('readFile reads files in the commit; others are missing', async () => {
    assert.strictEqual(await fs.readFile('.map/features/x.yaml'), 'x');
    assert.strictEqual(await fs.readFile('.map/control.yaml'), null);
  });

  test('exists is true for files and directories in the commit', async () => {
    assert.strictEqual(await fs.exists('.map/appmap.yaml'), true);
    assert.strictEqual(await fs.exists('.map/features'), true);
    assert.strictEqual(await fs.exists('.map/zones'), false);
  });
});

describe('buildGlanceHistory', () => {
  test('points are oldest first and end with the current map', async () => {
    const current = await snap('head', '2026-10-03T00:00:00Z', ['a', 'b', 'c']);
    const history = buildGlanceHistory(
      [await snap('two', '2026-10-02T00:00:00Z', ['a', 'b']), await snap('one', '2026-10-01T00:00:00Z', ['a'])],
      current
    );
    assert.deepStrictEqual(history.points.map(p => p.sha), ['one', 'two', 'head']);
    assert.deepStrictEqual(history.points.map(p => p.totals.features), [1, 2, 3]);
    assert.strictEqual(history.points[0].totals.surfaces, 1);
  });

  test('the current map is not counted twice when the head commit changed the map', async () => {
    const history = buildGlanceHistory([await snap('head', '2026-10-03T00:00:00Z', ['a'])], await snap('head', '2026-10-03T00:00:00Z', ['a', 'b']));
    assert.deepStrictEqual(history.points.map(p => p.totals.features), [2]);
  });

  test('skips snapshots that did not load', async () => {
    const broken: MapSnapshot = { sha: 'old', at: '2026-09-01T00:00:00Z', map: await loadMap(commit({}), '.map') };
    assert.ok(broken.map.errors.some(e => e.fatal));
    const history = buildGlanceHistory([broken], await snap('head', '2026-10-03T00:00:00Z', ['a']));
    assert.deepStrictEqual(history.points.map(p => p.sha), ['head']);
  });

  test('skips snapshots with another schema version', async () => {
    const v3: MapSnapshot = { sha: 'v3', at: '2026-09-01T00:00:00Z', map: await loadMap(commit({ '.map/appmap.yaml': 'schema_version: 3\nname: T\n' }), '.map') };
    const history = buildGlanceHistory([v3], await snap('head', '2026-10-03T00:00:00Z', ['a']));
    assert.deepStrictEqual(history.points.map(p => p.sha), ['head']);
  });

  test(`keeps at most ${HISTORY_POINTS} points`, async () => {
    const older = await Promise.all(
      Array.from({ length: HISTORY_POINTS + 5 }, (_, i) => snap(`c${i}`, `2026-09-${String(i + 1).padStart(2, '0')}T00:00:00Z`, ['a']))
    );
    const history = buildGlanceHistory(older, await snap('head', '2026-10-03T00:00:00Z', ['a']));
    assert.strictEqual(history.points.length, HISTORY_POINTS);
    assert.strictEqual(history.points[0].sha, 'c6');
    assert.strictEqual(history.points.at(-1)!.sha, 'head');
  });
});
