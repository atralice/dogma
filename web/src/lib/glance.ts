import type { AppMap, Feature, Surface, Zone, Decision, OwnershipEntry, CriticalityEntry } from '@appmap/core';
import { displayFeatureStatus } from '@appmap/core';

export type DisplayStatus = 'in-flight' | 'shipped' | 'parked';

export interface GlanceView {
  name: string;
  description?: string;
  totals: {
    surfaces: number;
    features: number;
    shipped: number;
    inFlight: number;
    parked: number;
    deprecatedHidden: number;
  };
  inFlight: Array<{
    id: string;
    title: string;
    surfaceId: string;
    surfaceTitle: string;
    what: string;
  }>;
  surfaces: Array<{
    id: string;
    title: string;
    what: string;
    counts: {
      total: number;
      shipped: number;
      inFlight: number;
      parked: number;
    };
    features: Array<{
      id: string;
      title: string;
      what: string;
      status: DisplayStatus;
    }>;
  }>;
  warnings: string[];
}

export interface SurfaceView {
  id: string;
  title: string;
  what: string;
  features: Array<{
    id: string;
    title: string;
    what: string;
    status: DisplayStatus;
    owners: string[];
    criticality?: 'critical' | 'standard' | 'experimental';
  }>;
}

export interface FeatureView {
  id: string;
  title: string;
  what: string;
  status: DisplayStatus;
  surfaceId: string;
  surfaceTitle: string;
  owners: string[];
  criticality?: 'critical' | 'standard' | 'experimental';
  zones: Array<{ id: string; title: string }>;
  dependsOn: string[];
  decisions: Array<{
    id: string;
    chosen: string;
    rejected: string;
    whyChosen: string;
    whyRejected: string;
  }>;
  reach?: string;
  why?: string;
}

export interface ZoneView {
  id: string;
  title: string;
  kind: 'service' | 'package' | 'db' | '3p';
  paths?: string[];
  usedByFeatures: Array<{
    id: string;
    title: string;
    status: DisplayStatus;
    surfaceTitle: string;
  }>;
}

/**
 * Maps a feature status to a display status using the core helper.
 * - building => in-flight
 * - shipped => shipped
 * - candidate => parked
 * - deprecated => null (hidden)
 * - unknown => parked (with warning)
 */
export function displayStatus(status: Feature['status'], warnings?: string[]): DisplayStatus | null {
  if (status === 'deprecated') {
    return null;
  }
  const mapped = displayFeatureStatus(status);
  if (mapped === status && status !== 'shipped') {
    // Unknown status
    if (warnings) {
      warnings.push(`Unknown status "${status}" mapped to parked`);
    }
    return 'parked';
  }
  // Convert core format to DisplayStatus format
  if (mapped === 'in flight') return 'in-flight';
  if (mapped === 'shipped') return 'shipped';
  if (mapped === 'parked') return 'parked';
  return 'parked'; // fallback
}

/** Sort features within a surface: in flight, shipped, parked, then alphabetical by title. */
function sortFeatures<T extends { title: string; status: DisplayStatus }>(features: T[]): T[] {
  const statusOrder: Record<DisplayStatus, number> = {
    'in-flight': 0,
    'shipped': 1,
    'parked': 2,
  };
  return features.slice().sort((a, b) => {
    const statusDiff = statusOrder[a.status] - statusOrder[b.status];
    if (statusDiff !== 0) return statusDiff;
    return a.title.localeCompare(b.title);
  });
}

export function buildGlance(map: AppMap, warnings: string[]): GlanceView {
  const viewWarnings: string[] = [];
  
  // Filter out deprecated surfaces
  const activeSurfaces = map.surfaces.filter(s => s.data.status !== 'deprecated');
  const activeSurfaceIds = new Set(activeSurfaces.map(s => s.data.id));
  
  // Filter out deprecated features AND features on deprecated surfaces
  const activeFeatures = map.features.filter(f => 
    f.data.status !== 'deprecated' && activeSurfaceIds.has(f.data.surface)
  );
  
  // Count deprecated features (including those on deprecated surfaces)
  const deprecatedCount = map.features.length - activeFeatures.length;
  
  // Map features with display status
  const featuresWithStatus = activeFeatures.map(f => {
    const status = displayStatus(f.data.status, viewWarnings);
    return status ? { feature: f, displayStatus: status } : null;
  }).filter((f): f is { feature: typeof map.features[0]; displayStatus: DisplayStatus } => f !== null);
  
  // Count by status
  const shipped = featuresWithStatus.filter(f => f.displayStatus === 'shipped').length;
  const inFlight = featuresWithStatus.filter(f => f.displayStatus === 'in-flight').length;
  const parked = featuresWithStatus.filter(f => f.displayStatus === 'parked').length;
  
  // Build in-flight list
  const inFlightList = featuresWithStatus
    .filter(f => f.displayStatus === 'in-flight')
    .map(({ feature }) => {
      const surface = map.surfaces.find(s => s.data.id === feature.data.surface);
      return {
        id: feature.data.id,
        title: feature.data.title,
        surfaceId: feature.data.surface,
        surfaceTitle: surface?.data.title || feature.data.surface,
        what: feature.data.what,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
  
  // Build surface views
  const surfaceViews = activeSurfaces.map(surface => {
    const surfaceFeatures = featuresWithStatus
      .filter(f => f.feature.data.surface === surface.data.id)
      .map(({ feature, displayStatus }) => ({
        id: feature.data.id,
        title: feature.data.title,
        what: feature.data.what,
        status: displayStatus,
      }));
    
    const sorted = sortFeatures(surfaceFeatures);
    
    return {
      id: surface.data.id,
      title: surface.data.title,
      what: surface.data.what,
      counts: {
        total: sorted.length,
        shipped: sorted.filter(f => f.status === 'shipped').length,
        inFlight: sorted.filter(f => f.status === 'in-flight').length,
        parked: sorted.filter(f => f.status === 'parked').length,
      },
      features: sorted,
    };
  }).sort((a, b) => {
    // Sort surfaces by feature count descending, then by title ascending
    const countDiff = b.counts.total - a.counts.total;
    if (countDiff !== 0) return countDiff;
    return a.title.localeCompare(b.title);
  });
  
  return {
    name: map.config.name,
    description: map.config.description,
    totals: {
      surfaces: activeSurfaces.length,
      features: activeFeatures.length,
      shipped,
      inFlight,
      parked,
      deprecatedHidden: deprecatedCount,
    },
    inFlight: inFlightList,
    surfaces: surfaceViews,
    warnings: [...warnings, ...viewWarnings],
  };
}

export function buildSurfaceView(
  map: AppMap,
  surfaceId: string,
  criticality: CriticalityEntry[],
  ownership: OwnershipEntry[]
): SurfaceView | null {
  const surface = map.surfaces.find(s => s.data.id === surfaceId);
  if (!surface || surface.data.status === 'deprecated') return null;
  
  const viewWarnings: string[] = [];
  const features = map.features
    .filter(f => f.data.surface === surfaceId && f.data.status !== 'deprecated')
    .map(f => {
      const status = displayStatus(f.data.status, viewWarnings);
      if (!status) return null;
      
      const crit = criticality.find(c => c.subject === `feature:${f.data.id}`);
      const ownershipEntry = ownership?.find(o => o.subject === `feature:${f.data.id}`);
      const owners = ownershipEntry ? ownershipEntry.owners : f.data.owners;
      
      return {
        id: f.data.id,
        title: f.data.title,
        what: f.data.what,
        status,
        owners,
        criticality: crit?.level,
      };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null);
  
  return {
    id: surface.data.id,
    title: surface.data.title,
    what: surface.data.what,
    features: sortFeatures(features),
  };
}

export function buildFeatureView(
  map: AppMap,
  featureId: string,
  ownership: OwnershipEntry[],
  criticality: CriticalityEntry[],
  decisions: Decision[]
): FeatureView | null {
  const feature = map.features.find(f => f.data.id === featureId);
  if (!feature || feature.data.status === 'deprecated') return null;
  
  const viewWarnings: string[] = [];
  const status = displayStatus(feature.data.status, viewWarnings);
  if (!status) return null;
  
  const surface = map.surfaces.find(s => s.data.id === feature.data.surface);
  const crit = criticality.find(c => c.subject === `feature:${featureId}`);
  
  // Resolve owners: first from ownership.yaml, then fall back to feature file
  const ownershipEntry = ownership.find(o => o.subject === `feature:${featureId}`);
  const owners = ownershipEntry ? ownershipEntry.owners : feature.data.owners;
  
  const featureZones = feature.data.zones || [];
  const zones = featureZones
    .map(zoneId => {
      const zone = map.zones.find(z => z.data.id === zoneId);
      return zone ? { id: zone.data.id, title: zone.data.title } : null;
    })
    .filter((z): z is { id: string; title: string } => z !== null);
  
  // Filter decisions by subjects containing feature:{id}
  const featureDecisions = decisions
    .filter(d => d.subjects.includes(`feature:${featureId}`))
    .map(d => ({
      id: d.id,
      chosen: d.chosen,
      rejected: d.rejected,
      whyChosen: d.why_chosen,
      whyRejected: d.why_rejected,
    }));
  
  return {
    id: feature.data.id,
    title: feature.data.title,
    what: feature.data.what,
    status,
    surfaceId: feature.data.surface,
    surfaceTitle: surface?.data.title || feature.data.surface,
    owners,
    criticality: crit?.level,
    zones,
    dependsOn: feature.data.depends_on || [],
    decisions: featureDecisions,
    why: feature.data.why,
  };
}

export function buildZoneView(map: AppMap, zoneId: string): ZoneView | null {
  const zone = map.zones.find(z => z.data.id === zoneId);
  if (!zone) return null;
  
  const viewWarnings: string[] = [];
  const usedByFeatures = map.features
    .filter(f => {
      if (!f.data.zones?.includes(zoneId)) return false;
      if (f.data.status === 'deprecated') return false;
      const surface = map.surfaces.find(s => s.data.id === f.data.surface);
      if (surface?.data.status === 'deprecated') return false;
      return true;
    })
    .map(f => {
      const status = displayStatus(f.data.status, viewWarnings);
      if (!status) return null;
      
      const surface = map.surfaces.find(s => s.data.id === f.data.surface);
      
      return {
        id: f.data.id,
        title: f.data.title,
        status,
        surfaceTitle: surface?.data.title || f.data.surface,
      };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null)
    .sort((a, b) => a.title.localeCompare(b.title));
  
  return {
    id: zone.data.id,
    title: zone.data.title,
    kind: zone.data.kind,
    paths: zone.data.paths,
    usedByFeatures,
  };
}
