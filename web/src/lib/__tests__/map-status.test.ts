import { describe, test } from 'node:test';
import assert from 'node:assert';
import type { AppMap } from '@appmap/core';
import { mapStatus } from '../map-status';

const base: AppMap = {
  config: { schema_version: 5, name: 'x', github: null },
  surfaces: [{ file: 'surfaces/cli.yaml', data: { id: 'cli', title: 'CLI', what: '' } }],
  features: [],
  modules: [],
  flows: [],
  decisions: [],
  control: {},
  tools: {},
  raw: [],
  errors: [],
};
const withConfigError = (error: string): AppMap => ({ ...base, surfaces: [], errors: [{ file: 'appmap.yaml', error, fatal: true }] });

describe('mapStatus', () => {
  test('a loaded map is ok', () => assert.deepEqual(mapStatus(base), { kind: 'ok' }));
  test('a missing config or an empty map is the Install screen', () => {
    assert.deepEqual(mapStatus(withConfigError('file not found')), { kind: 'missing' });
    assert.deepEqual(mapStatus({ ...base, surfaces: [] }), { kind: 'missing' });
  });
  test('any other config failure is an error with its reason, not Install', () => {
    for (const error of ['GitHub 401 reading .map/appmap.yaml: Bad credentials', 'fetch failed', 'bad indentation of a mapping entry (3:1)']) {
      assert.deepEqual(mapStatus(withConfigError(error)), { kind: 'error', message: error });
    }
  });
  test('a v3 map is an error that says to migrate, even when it has no parts', () => {
    for (const map of [base, { ...base, surfaces: [] }]) {
      const status = mapStatus({ ...map, config: { ...map.config, schema_version: 3 } });
      assert.strictEqual(status.kind, 'error');
      assert.match(status.kind === 'error' ? status.message : '', /schema v3 map\. Migrate it to v5/);
    }
  });
  test('a v4 map is an error that says to migrate to modules (D-40)', () => {
    const status = mapStatus({ ...base, config: { ...base.config, schema_version: 4 } });
    assert.strictEqual(status.kind, 'error');
    assert.match(status.kind === 'error' ? status.message : '', /schema v4 map\. Migrate it to v5/);
  });
  test('another schema version is an error', () => {
    const status = mapStatus({ ...base, config: { ...base.config, schema_version: 6 } });
    assert.strictEqual(status.kind, 'error');
    assert.match(status.kind === 'error' ? status.message : '', /expected 5, got 6/);
  });
});
