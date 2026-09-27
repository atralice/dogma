import type { AppMap } from '@appmap/core';

/**
 * What the repo page should show. Only a missing `appmap.yaml` (or a map with nothing in it) is the
 * Install screen; any other config failure (auth, network, rate limit, bad YAML) throws, so it's
 * reported instead of looking like a repo without a map.
 */
export function mapStatus(map: AppMap): 'missing' | 'ok' {
  const configError = map.errors.find(e => e.file === '.map/appmap.yaml');
  if (configError && configError.error !== 'file not found') {
    throw new Error(`Couldn't load .map/appmap.yaml: ${configError.error}`);
  }
  const empty = map.surfaces.length === 0 && map.features.length === 0 && map.zones.length === 0;
  return configError || empty ? 'missing' : 'ok';
}
