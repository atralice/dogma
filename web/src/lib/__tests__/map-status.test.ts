import { describe, test } from 'node:test';
import assert from 'node:assert';
import type { AppMap } from '@appmap/core';
import { mapStatus } from '../map-status';

const base: AppMap = {
  config: { schema_version: 3, name: 'x', github: null, modes: [] },
  surfaces: [{ file: 'surfaces/cli.yaml', data: { id: 'cli', title: 'CLI', what: '', owners: ['a'] } }],
  features: [],
  zones: [],
  decisions: [],
  ownership: [],
  criticality: [],
  errors: [],
};
const withConfigError = (error: string): AppMap => ({ ...base, surfaces: [], errors: [{ file: '.map/appmap.yaml', error, fatal: true }] });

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
});
