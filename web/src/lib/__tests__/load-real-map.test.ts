import { describe, it, mock } from 'node:test';
import assert from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { GitHubFS } from '../github-fs';
import { loadMap } from '@appmap/core';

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
      assert.strictEqual(map.config.schema_version, 3, 'Should be schema v3');
      assert.strictEqual(map.config.name, 'appmap', 'Name should be appmap');
      assert.strictEqual(map.config.github, 'atralice/appmap', 'GitHub should be atralice/appmap');

      // Verify surfaces loaded (4)
      assert.strictEqual(map.surfaces.length, 4, 'Should have 4 surfaces');
      const surfaceIds = map.surfaces.map(s => s.data.id).sort();
      assert.deepStrictEqual(
        surfaceIds,
        ['cli', 'control', 'integrations', 'map-authoring'],
        'Should have cli, control, integrations, map-authoring surfaces'
      );

      // Verify features loaded (7)
      assert.strictEqual(map.features.length, 7, 'Should have 7 features');
      const featureIds = map.features.map(f => f.data.id).sort();
      assert.deepStrictEqual(
        featureIds,
        ['github-sync', 'jev-gates', 'map-pack', 'map-validate', 'map-whoowns', 'surface-feature-model', 'zone-model'],
        'Should have correct feature IDs'
      );

      // Verify zones loaded (4)
      assert.strictEqual(map.zones.length, 4, 'Should have 4 zones');
      const zoneIds = map.zones.map(z => z.data.id).sort();
      assert.deepStrictEqual(
        zoneIds,
        ['cli', 'docs', 'github', 'map-files'],
        'Should have cli, docs, github, map-files zones'
      );

      // Verify decisions loaded (3)
      assert.strictEqual(map.decisions.length, 3, 'Should have 3 decisions');
      const decisionIds = map.decisions.map(d => d.data.id).sort();
      assert.deepStrictEqual(
        decisionIds,
        ['schema-v2-surface-feature', 'storage-text-sot', 'zone-not-region'],
        'Should have correct decision IDs'
      );

      console.log('\n✓ Successfully loaded atralice/appmap .map/ through GitHubFS:');
      console.log(`  - Config: schema v${map.config.schema_version}, ${map.config.name}, ${map.config.github}`);
      console.log(`  - Surfaces: ${map.surfaces.length} (${surfaceIds.join(', ')})`);
      console.log(`  - Features: ${map.features.length} (${featureIds.join(', ')})`);
      console.log(`  - Zones: ${map.zones.length} (${zoneIds.join(', ')})`);
      console.log(`  - Decisions: ${map.decisions.length} (${decisionIds.join(', ')})`);
      console.log(`  - Ownership entries: ${map.ownership.length}`);
      console.log(`  - Criticality entries: ${map.criticality.length}`);
      console.log(`  - Errors: ${map.errors.length}`);
      console.log(`  - API requests: ${requestLog.length}\n`);

    } finally {
      global.fetch = originalFetch;
    }
  });
});
