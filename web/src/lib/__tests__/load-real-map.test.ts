import { describe, it, mock } from 'node:test';
import assert from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { GitHubFS } from '../github-fs';
import { loadMap, SCHEMA_VERSION } from '@appmap/core';

// Generate mock from REAL .map/ directory on disk
function generateMockFromRealMap(mapDir: string) {
  const responses = new Map<string, any>();

  function scanDirectory(dir: string, urlPath: string) {
    try {
      const entries = readdirSync(dir);
      const files: Array<{ name: string; type: string }> = [];

      for (const entry of entries) {
        const fullPath = join(dir, entry);
        const stat = statSync(fullPath);

        if (stat.isFile() && (entry.endsWith('.yaml') || entry.endsWith('.yml'))) {
          files.push({ name: entry, type: 'file' });

          // Read file content and store base64
          const content = readFileSync(fullPath, 'utf-8');
          const base64 = Buffer.from(content).toString('base64');
          responses.set(`${urlPath}/${entry}`, {
            ok: true,
            json: async () => ({ type: 'file', content: base64 }),
          });
        } else if (stat.isDirectory()) {
          scanDirectory(fullPath, `${urlPath}/${entry}`);
        }
      }

      // Store directory listing
      if (files.length > 0 || entries.some(e => statSync(join(dir, e)).isDirectory())) {
        responses.set(urlPath, {
          ok: true,
          json: async () => files,
        });
      }
    } catch (err) {
      // Directory doesn't exist
      responses.set(urlPath, { ok: false, status: 404 });
    }
  }

  scanDirectory(mapDir, '/.map');
  return responses;
}

describe('Load real appmap repo', () => {
  it('should load atralice/appmap .map/ directory through GitHubFS', async () => {
    const mapDir = join(process.cwd(), '../.map');
    const mockResponses = generateMockFromRealMap(mapDir);

    const originalFetch = global.fetch;
    let requestLog: string[] = [];
    
    global.fetch = mock.fn(async (url: string) => {
      requestLog.push(url);
      
      // Extract the path from the URL
      const match = url.match(/\/contents(\/\.map[^?]*)/);
      if (!match) {
        return { ok: false, status: 404 } as Response;
      }

      const path = match[1];
      const response = mockResponses.get(path);
      
      if (response) {
        return response as Response;
      }

      return { ok: false, status: 404 } as Response;
    }) as typeof fetch;

    try {
      const fs = new GitHubFS({
        owner: 'atralice',
        repo: 'appmap',
        ref: 'main',
        token: 'mock-token',
      });

      // Load the map using core loader
      const map = await loadMap(fs, '.map');

      // Verify the map loaded correctly
      assert.ok(map.config, 'Config should exist');
      assert.strictEqual(map.config.schema_version, SCHEMA_VERSION, `Should be schema v${SCHEMA_VERSION}`);
      assert.strictEqual(map.config.name, 'appmap', 'Name should be appmap');
      assert.strictEqual(map.config.github, 'atralice/appmap', 'GitHub should be atralice/appmap');

      // Expected ids come from the files on disk, so editing .map/ never breaks this test.
      const idsOnDisk = (dir: string) =>
        readdirSync(join(mapDir, dir)).filter(f => /\.ya?ml$/.test(f)).map(f => f.replace(/\.ya?ml$/, '')).sort();
      for (const kind of ['surfaces', 'features', 'zones', 'decisions'] as const) {
        // Decision files are named by uid; everything else by id.
        const loaded = map[kind].map((item: { data: { id: string; uid?: string } }) => (kind === 'decisions' ? item.data.uid : item.data.id)).sort();
        assert.deepStrictEqual(loaded, idsOnDisk(kind), `${kind} should match .map/${kind}/`);
      }
      assert.deepStrictEqual(map.errors, [], 'the real map should load without errors');
    } finally {
      global.fetch = originalFetch;
    }
  });
});
