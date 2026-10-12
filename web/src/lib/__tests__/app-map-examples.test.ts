import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { join, relative, resolve } from 'path';
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { loadMap, validate, type VirtualFS } from '@appmap/core';
import { buildAppMapView } from '../app-map';

// The app map examples (web/examples/app-map) are small repos that the local preview draws with the real Map page.
// Each one must be a valid map, as a repo's map is: an arc to a place that is not there is dropped silently on the map.

const disk: VirtualFS = {
  readFile: async (p) => (existsSync(p) ? readFileSync(p, 'utf-8') : null),
  exists: async (p) => existsSync(p),
  readDir: async (p) => (existsSync(p) ? readdirSync(p) : []),
};
const examplesDir = resolve(__dirname, '../../../examples/app-map');
const filesOf = (dir: string, root = dir): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesOf(p, root) : [relative(root, p)];
  });

for (const slug of readdirSync(examplesDir).filter((f) => existsSync(join(examplesDir, f, '.map')))) {
  test(`app map example ${slug} - a valid map that the Map page can draw`, async () => {
    const root = join(examplesDir, slug);
    const map = await loadMap(disk, join(root, '.map'));
    const result = validate(map, { files: filesOf(root) });
    assert.deepEqual(result.errors, []);
    const view = buildAppMapView(map);
    assert.ok(view.nodes.some((n) => n.box), 'it draws places');
  });
}
