import type { AppMap } from '@appmap/core';

export type MapStatus = { kind: 'ok' } | { kind: 'missing' } | { kind: 'error'; message: string };

/**
 * What the repo page should show. Only a missing `appmap.yaml` (or a map with nothing in it) is the
 * Install screen; any other config failure (auth, network, rate limit, bad YAML) is reported as an
 * error with its reason, instead of looking like a repo without a map.
 */
export function mapStatus(map: AppMap): MapStatus {
  const configError = map.errors.find(e => e.file === '.map/appmap.yaml');
  if (configError && configError.error !== 'file not found') return { kind: 'error', message: configError.error };
  const empty = map.surfaces.length === 0 && map.features.length === 0 && map.zones.length === 0;
  return configError || empty ? { kind: 'missing' } : { kind: 'ok' };
}
