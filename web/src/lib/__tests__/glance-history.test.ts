import { describe, test } from 'node:test';
import assert from 'node:assert';
import { loadMap } from '@appmap/core';
import { activityDays, buildGlanceHistory, fromCommitActivity, HISTORY_POINTS, limiter, treeFS, withTimeout, type MapSnapshot } from '../glance-history';

const commit = (files: Record<string, string>) => treeFS(Object.keys(files), async path => files[path] ?? null);

const mapFiles = (features: string[]) => ({
  '.map/appmap.yaml': 'schema_version: 5\nname: T\n',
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
    assert.deepStrictEqual(await fs.readDir('.map/modules'), []);
  });

  test('readFile reads files in the commit; others are missing', async () => {
    assert.strictEqual(await fs.readFile('.map/features/x.yaml'), 'x');
    assert.strictEqual(await fs.readFile('.map/control.yaml'), null);
  });

  test('exists is true for files and directories in the commit', async () => {
    assert.strictEqual(await fs.exists('.map/appmap.yaml'), true);
    assert.strictEqual(await fs.exists('.map/features'), true);
    assert.strictEqual(await fs.exists('.map/modules'), false);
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

  test('keeps maps of older schema versions: the trend shows the whole life of the map', async () => {
    const v3: MapSnapshot = { sha: 'v3', at: '2026-09-01T00:00:00Z', map: await loadMap(commit({ ...mapFiles(['a']), '.map/appmap.yaml': 'schema_version: 3\nname: T\n' }), '.map') };
    const history = buildGlanceHistory([v3], await snap('head', '2026-10-03T00:00:00Z', ['a', 'b']));
    assert.deepStrictEqual(history.points.map(p => [p.sha, p.totals.features]), [['v3', 1], ['head', 2]]);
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

describe('activityDays', () => {
  test('counts commits per UTC day for whole weeks ending on the given day', () => {
    const days = activityDays(['2026-10-03T09:00:00Z', '2026-10-03T23:59:00Z', '2026-10-01T00:00:00Z', '2025-01-01T00:00:00Z'], new Date('2026-10-03T12:00:00Z'), 2);
    assert.strictEqual(days.length, 14);
    assert.deepStrictEqual(days.at(-1), { date: '2026-10-03', count: 2 });
    assert.deepStrictEqual(days.at(-3), { date: '2026-10-01', count: 1 });
    assert.strictEqual(days[0].date, '2026-09-20');
    assert.strictEqual(days.reduce((n, d) => n + d.count, 0), 3);
  });
});

describe('fromCommitActivity', () => {
  test('turns GitHub weeks into days and drops days after today', () => {
    // 2026-09-27 is a Sunday.
    const week = Date.UTC(2026, 8, 27) / 1000;
    const days = fromCommitActivity([{ week, days: [0, 1, 2, 3, 4, 5, 6] }], new Date('2026-09-30T08:00:00Z'));
    assert.deepStrictEqual(days, [
      { date: '2026-09-27', count: 0 },
      { date: '2026-09-28', count: 1 },
      { date: '2026-09-29', count: 2 },
      { date: '2026-09-30', count: 3 },
    ]);
  });
});

describe('withTimeout', () => {
  test('gives the value when it comes in time', async () => {
    assert.strictEqual(await withTimeout(Promise.resolve(1), 50, 0), 1);
  });

  test('gives the fallback when the promise is too slow', async () => {
    assert.strictEqual(await withTimeout(new Promise<number>(() => {}), 10, 0), 0);
  });
});

describe('limiter', () => {
  test('runs at most n tasks at a time, and all of them', async () => {
    const queue = limiter(2);
    let running = 0;
    let most = 0;
    const task = (v: number) => queue(async () => {
      running++;
      most = Math.max(most, running);
      await new Promise(done => setTimeout(done, 5));
      running--;
      return v;
    });
    assert.deepStrictEqual(await Promise.all([1, 2, 3, 4, 5].map(task)), [1, 2, 3, 4, 5]);
    assert.strictEqual(most, 2);
  });

  test('a failed task frees its place', async () => {
    const queue = limiter(1);
    await assert.rejects(queue(async () => { throw new Error('boom'); }));
    assert.strictEqual(await queue(async () => 'next'), 'next');
  });
});
