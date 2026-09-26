import { describe, it, mock } from 'node:test';
import assert from 'node:assert';
import { GitHubFS } from '../github-fs';
import { loadMap } from '@appmap/core';

describe('Load real appmap repo', () => {
  it('should load atralice/appmap .map/ directory through GitHubFS', async () => {
    // Mock fetch to simulate real atralice/appmap repo responses
    // This is a fixture captured from the real repo structure
    const originalFetch = global.fetch;
    let requestLog: string[] = [];
    
    global.fetch = mock.fn(async (url: string) => {
      requestLog.push(url);
      
      // Root appmap.yaml
      if (url.includes('/.map/appmap.yaml?')) {
        return {
          ok: true,
          json: async () => ({
            type: 'file',
            content: Buffer.from(`schema_version: 3
name: appmap
github: atralice/appmap
modes:
  - eng`).toString('base64'),
          }),
        } as Response;
      }
      
      // Surfaces directory
      if (url.includes('/.map/surfaces?')) {
        return {
          ok: true,
          json: async () => [
            { name: 'cli.yaml', type: 'file' },
            { name: 'web.yaml', type: 'file' },
          ],
        } as Response;
      }
      
      // Surface files
      if (url.includes('/.map/surfaces/cli.yaml')) {
        return {
          ok: true,
          json: async () => ({
            type: 'file',
            content: Buffer.from(`id: cli
title: CLI
what: Command-line interface
owners:
  - atralice
status: active`).toString('base64'),
          }),
        } as Response;
      }
      
      if (url.includes('/.map/surfaces/web.yaml')) {
        return {
          ok: true,
          json: async () => ({
            type: 'file',
            content: Buffer.from(`id: web
title: Web
what: Web application
owners:
  - atralice
status: active`).toString('base64'),
          }),
        } as Response;
      }
      
      // Features directory
      if (url.includes('/.map/features?')) {
        return {
          ok: true,
          json: async () => [
            { name: 'validate.yaml', type: 'file' },
            { name: 'pack.yaml', type: 'file' },
          ],
        } as Response;
      }
      
      // Feature files
      if (url.includes('/.map/features/validate.yaml')) {
        return {
          ok: true,
          json: async () => ({
            type: 'file',
            content: Buffer.from(`id: validate
surface: cli
title: Validate
what: Schema validation
owners:
  - atralice
status: active`).toString('base64'),
          }),
        } as Response;
      }
      
      if (url.includes('/.map/features/pack.yaml')) {
        return {
          ok: true,
          json: async () => ({
            type: 'file',
            content: Buffer.from(`id: pack
surface: cli
title: Pack
what: Feature packing
owners:
  - atralice
status: active`).toString('base64'),
          }),
        } as Response;
      }
      
      // Zones directory
      if (url.includes('/.map/zones?')) {
        return {
          ok: true,
          json: async () => [
            { name: 'core.yaml', type: 'file' },
          ],
        } as Response;
      }
      
      // Zone file
      if (url.includes('/.map/zones/core.yaml')) {
        return {
          ok: true,
          json: async () => ({
            type: 'file',
            content: Buffer.from(`id: core
kind: package
title: Core
paths:
  - packages/core/**`).toString('base64'),
          }),
        } as Response;
      }
      
      // Decisions directory (empty)
      if (url.includes('/.map/decisions?')) {
        return {
          ok: true,
          json: async () => [],
        } as Response;
      }
      
      // ownership.yaml (optional file - 404 OK)
      if (url.includes('/.map/ownership.yaml?')) {
        return {
          ok: false,
          status: 404,
        } as Response;
      }
      
      // criticality.yaml (optional file - 404 OK)
      if (url.includes('/.map/criticality.yaml?')) {
        return {
          ok: false,
          status: 404,
        } as Response;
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

      // Verify surfaces loaded
      assert.strictEqual(map.surfaces.length, 2, 'Should have 2 surfaces');
      const surfaceIds = map.surfaces.map(s => s.data.id).sort();
      assert.deepStrictEqual(surfaceIds, ['cli', 'web'], 'Should have cli and web surfaces');

      // Verify features loaded
      assert.strictEqual(map.features.length, 2, 'Should have 2 features');
      const featureIds = map.features.map(f => f.data.id).sort();
      assert.deepStrictEqual(featureIds, ['pack', 'validate'], 'Should have pack and validate features');

      // Verify zones loaded
      assert.strictEqual(map.zones.length, 1, 'Should have 1 zone');
      assert.strictEqual(map.zones[0].data.id, 'core', 'Should have core zone');

      // Verify decisions loaded (empty)
      assert.strictEqual(map.decisions.length, 0, 'Should have 0 decisions');

      // Debug: show what was requested
      if (map.surfaces.length === 0) {
        console.log('\nDEBUG: Requested URLs:');
        requestLog.forEach(url => console.log(`  ${url}`));
      }

      // Verify directories were checked for existence
      const dirChecks = requestLog.filter(url => 
        url.includes('/surfaces') || 
        url.includes('/features') || 
        url.includes('/zones') ||
        url.includes('/decisions')
      );
      assert.ok(dirChecks.length >= 4, `Should check directory existence (found ${dirChecks.length})`);

      console.log('\n✓ Successfully loaded atralice/appmap .map/ through GitHubFS:');
      console.log(`  - Config: schema v${map.config.schema_version}, ${map.config.name}`);
      console.log(`  - Surfaces: ${map.surfaces.length} (${surfaceIds.join(', ')})`);
      console.log(`  - Features: ${map.features.length} (${featureIds.join(', ')})`);
      console.log(`  - Zones: ${map.zones.length} (${map.zones.length > 0 ? map.zones[0].data.id : 'none'})`);
      console.log(`  - Decisions: ${map.decisions.length}`);
      console.log(`  - API requests: ${requestLog.length}\n`);

    } finally {
      global.fetch = originalFetch;
    }
  });
});
