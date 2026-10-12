import { SCHEMA_VERSION, validate, type AppMap } from '@appmap/core';

export type MapStatus = { kind: 'ok' } | { kind: 'missing' } | { kind: 'error'; message: string };

/**
 * What the repo page should show. Only a missing `appmap.yaml` (or a map with nothing in it) is the
 * Install screen; any other config failure (auth, network, rate limit, bad YAML, an old schema) is
 * reported as an error with its reason, instead of looking like a repo without a map.
 */
export function mapStatus(map: AppMap): MapStatus {
  const configError = map.errors.find(e => e.file === 'appmap.yaml');
  if (configError && configError.error !== 'file not found') return { kind: 'error', message: configError.error };
  if (configError) return { kind: 'missing' };
  if (map.config.schema_version !== SCHEMA_VERSION) {
    // The validator words the reason, including how to migrate a v3 map.
    const reason = validate(map).errors.find(e => e.startsWith('appmap.yaml [schema_version]'));
    return { kind: 'error', message: reason ?? `Unsupported schema version ${map.config.schema_version}` };
  }
  const empty = map.surfaces.length === 0 && map.features.length === 0 && map.modules.length === 0;
  return empty ? { kind: 'missing' } : { kind: 'ok' };
}
