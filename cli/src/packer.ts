import { existsSync } from 'fs';
import { join } from 'path';
import { loadMap, type AppMap } from './loader.js';
import type {
  PackResult,
  PackedFeature,
  PackedSurface,
  Feature
} from './types.js';

function findMapDir(start: string): string | null {
  let current = start;
  const root = '/';
  
  while (current !== root) {
    const candidate = join(current, '.map');
    if (existsSync(candidate)) {
      return candidate;
    }
    const parent = join(current, '..');
    if (parent === current) break;
    current = parent;
  }
  
  return null;
}

export function pack(cwd: string, target: string | null): PackResult {
  const mapDir = findMapDir(cwd);
  if (!mapDir) {
    throw new Error('.map/ directory not found (searched up from current directory)');
  }

  const map = loadMap(mapDir);
  
  const fatalErrors = map.errors.filter(e => e.fatal);
  if (fatalErrors.length > 0) {
    throw new Error(`Failed to load data: ${fatalErrors.map(e => `${e.file}: ${e.error}`).join(', ')}`);
  }

  if (map.config.schema_version !== 3) {
    throw new Error(`Unsupported schema version: ${map.config.schema_version}. Expected 3.`);
  }

  const surfaces = map.surfaces.map(i => i.data);
  const features = map.features.map(i => i.data);
  const surfaceIds = new Set(surfaces.map(s => s.id));
  const featureIds = new Set(features.map(f => f.id));
  
  if (surfaceIds.size !== surfaces.length) {
    throw new Error('Duplicate surface IDs found (run map validate for details)');
  }
  if (featureIds.size !== features.length) {
    throw new Error('Duplicate feature IDs found (run map validate for details)');
  }

  if (!target) {
    return packDefault(map);
  }

  if (target.startsWith('surface:')) {
    const surfaceId = target.slice('surface:'.length);
    return packSurface(map, surfaceId);
  }

  const featureId = target.startsWith('feature:') ? target.slice('feature:'.length) : target;
  return packFeature(map, featureId);
}

function packDefault(map: AppMap): PackResult {
  const features = map.features.map(i => i.data);
  const shippedCriticalFeatures = features.filter(f => {
    if (f.status !== 'shipped') return false;
    return map.criticality.some(c => c.subject === `feature:${f.id}` && c.level === 'critical');
  });

  const packed = shippedCriticalFeatures.map(f => packFeatureData(map, f));

  return {
    schema_version: map.config.schema_version,
    type: 'multi-feature',
    data: packed
  };
}

function packSurface(map: AppMap, surfaceId: string): PackResult {
  const surfaces = map.surfaces.map(i => i.data);
  const features = map.features.map(i => i.data);
  const zones = map.zones.map(i => i.data);
  
  const surface = surfaces.find(s => s.id === surfaceId);
  if (!surface) {
    throw new Error(`Surface not found: ${surfaceId}`);
  }

  const surfaceFeatures = features.filter(f => f.surface === surfaceId);
  const featureSubjects = new Set(surfaceFeatures.map(f => `feature:${f.id}`));
  featureSubjects.add(`surface:${surfaceId}`);
  
  const relatedDecisions = map.decisions
    .map(d => d.data)
    .filter(d => d.subjects.some(s => featureSubjects.has(s)));

  const zoneIds = new Set<string>();
  for (const feature of surfaceFeatures) {
    if (feature.zones) {
      feature.zones.forEach(z => zoneIds.add(z));
    }
  }
  const relatedZones = zones.filter(z => zoneIds.has(z.id));
  
  for (const zone of relatedZones) {
    featureSubjects.add(`zone:${zone.id}`);
  }

  const relatedOwnership = map.ownership.filter(o => featureSubjects.has(o.subject));
  const relatedCriticality = map.criticality.filter(c => featureSubjects.has(c.subject));

  const packed: PackedSurface = {
    surface,
    features: surfaceFeatures,
    zones: relatedZones,
    decisions: relatedDecisions,
    ownership: relatedOwnership,
    criticality: relatedCriticality
  };

  return {
    schema_version: map.config.schema_version,
    type: 'surface',
    data: packed
  };
}

function packFeature(map: AppMap, featureId: string): PackResult {
  const features = map.features.map(i => i.data);
  const feature = features.find(f => f.id === featureId);

  if (!feature) {
    throw new Error(`Feature not found: ${featureId}`);
  }

  const packed = packFeatureData(map, feature);
  
  return {
    schema_version: map.config.schema_version,
    type: 'feature',
    data: packed
  };
}

function packFeatureData(map: AppMap, feature: Feature): PackedFeature {
  const surfaces = map.surfaces.map(i => i.data);
  const zones = map.zones.map(i => i.data);
  
  const surface = surfaces.find(s => s.id === feature.surface);
  if (!surface) {
    throw new Error(`Surface not found for feature ${feature.id}: ${feature.surface}`);
  }

  const featureZones = feature.zones
    ? zones.filter(z => feature.zones!.includes(z.id))
    : [];

  const relatedDecisions = map.decisions
    .map(d => d.data)
    .filter(d => d.subjects.includes(`feature:${feature.id}`));

  const featureOwnership = map.ownership.find(o => o.subject === `feature:${feature.id}`);
  const featureCriticality = map.criticality.find(c => c.subject === `feature:${feature.id}`);

  return {
    feature,
    surface,
    zones: featureZones,
    decisions: relatedDecisions,
    ownership: featureOwnership,
    criticality: featureCriticality
  };
}
