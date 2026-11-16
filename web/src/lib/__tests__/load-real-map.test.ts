import { describe, it } from 'node:test';
import assert from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { GitHubFS } from '../github-fs';
import { fakeGitRepo } from './fake-git';
import { ownBlueprint } from './fake-github';
import { loadMap, SCHEMA_VERSION } from '@appmap/core';

/** Every file under the real .map/ on disk, as paths relative to it. */
function filesOnDisk(dir: string, prefix = ''): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) Object.assign(files, filesOnDisk(full, `${prefix}${entry}/`));
    else files[`${prefix}${entry}`] = readFileSync(full, 'utf-8');
  }
  return files;
}

describe('Load real appmap repo', () => {
  it('should load atralice/appmap .map/ directory through GitHubFS', async () => {
    const mapDir = join(process.cwd(), '../.map');
    const originalFetch = global.fetch;
    fakeGitRepo('atralice', 'appmap', 'main', filesOnDisk(mapDir));

    try {
      const fs = new GitHubFS({
        owner: 'atralice',
        repo: 'appmap',
        ref: 'main',
        token: 'mock-token',
      });

      // Load the map using core loader
      // The map comes through GitHubFS. The decisions come from the blueprint branch (D-78).
      const map = await loadMap(fs, '.map', ownBlueprint());

      // Verify the map loaded correctly
      assert.ok(map.config, 'Config should exist');
      assert.strictEqual(map.config.schema_version, SCHEMA_VERSION, `Should be schema v${SCHEMA_VERSION}`);
      assert.strictEqual(map.config.name, 'appmap', 'Name should be appmap');
      assert.strictEqual(map.config.github, 'atralice/appmap', 'GitHub should be atralice/appmap');

      // Expected ids come from the files on disk, so editing .map/ never breaks this test.
      const ids = (names: string[]) => names.filter(f => /\.ya?ml$/.test(f)).map(f => f.replace(/\.ya?ml$/, '')).sort();
      const idsOnDisk = async (dir: string) => ids(dir === 'decisions' ? await ownBlueprint().readDir('decisions') : readdirSync(join(mapDir, dir)));
      for (const kind of ['surfaces', 'features', 'modules', 'decisions'] as const) {
        // Decision files are named by uid; everything else by id.
        const loaded = map[kind].map((item: { data: { id: string; uid?: string } }) => (kind === 'decisions' ? item.data.uid : item.data.id)).sort();
        assert.deepStrictEqual(loaded, await idsOnDisk(kind), `${kind} should match .map/${kind}/ or the blueprint`);
      }
      assert.deepStrictEqual(map.errors, [], 'the real map should load without errors');
    } finally {
      global.fetch = originalFetch;
    }
  });
});
