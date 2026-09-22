import { existsSync } from 'fs';
import { join } from 'path';
import { loadMap, type AppMap } from './loader.js';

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

interface WhoOwnsResult {
  subject: string;
  ownership?: {
    owners: string[];
    backup?: string[];
  };
  criticality?: {
    level: 'critical' | 'standard' | 'experimental';
  };
  metadata?: {
    title?: string;
    what?: string;
    status?: string;
  };
}

function resolveSubject(map: AppMap, input: string): string | null {
  // If already prefixed, validate it exists
  if (input.startsWith('feature:') || input.startsWith('surface:') || input.startsWith('zone:')) {
    const [type, id] = input.split(':', 2);
    
    if (type === 'feature' && map.features.some(f => f.data.id === id)) {
      return input;
    }
    if (type === 'surface' && map.surfaces.some(s => s.data.id === id)) {
      return input;
    }
    if (type === 'zone' && map.zones.some(z => z.data.id === id)) {
      return input;
    }
    
    return null;
  }
  
  // Try to infer type from bare ID
  if (map.features.some(f => f.data.id === input)) {
    return `feature:${input}`;
  }
  if (map.surfaces.some(s => s.data.id === input)) {
    return `surface:${input}`;
  }
  if (map.zones.some(z => z.data.id === input)) {
    return `zone:${input}`;
  }
  
  return null;
}

function getMetadata(map: AppMap, subject: string): WhoOwnsResult['metadata'] {
  const [type, id] = subject.split(':', 2);
  
  switch (type) {
    case 'feature': {
      const feature = map.features.find(f => f.data.id === id);
      if (feature) {
        return {
          title: feature.data.title,
          what: feature.data.what,
          status: feature.data.status,
        };
      }
      break;
    }
    case 'surface': {
      const surface = map.surfaces.find(s => s.data.id === id);
      if (surface) {
        return {
          title: surface.data.title,
          what: surface.data.what,
          status: surface.data.status,
        };
      }
      break;
    }
    case 'zone': {
      const zone = map.zones.find(z => z.data.id === id);
      if (zone) {
        return {
          title: zone.data.title,
          what: undefined,
        };
      }
      break;
    }
  }
  
  return undefined;
}

export function whoowns(cwd: string, subject: string | null): WhoOwnsResult | WhoOwnsResult[] {
  const mapDir = findMapDir(cwd);
  if (!mapDir) {
    throw new Error('.map/ directory not found (searched up from current directory)');
  }

  const map = loadMap(mapDir);
  
  const fatalErrors = map.errors.filter(e => e.fatal);
  if (fatalErrors.length > 0) {
    throw new Error(`Failed to load data: ${fatalErrors.map(e => `${e.file}: ${e.error}`).join(', ')}`);
  }

  // If no subject provided, list all critical subjects or all ownership rows
  if (!subject) {
    const criticalSubjects = map.criticality
      .filter(c => c.level === 'critical')
      .map(c => c.subject);
    
    // If there are critical subjects, show only those; otherwise show all ownership
    const subjects = criticalSubjects.length > 0 
      ? criticalSubjects 
      : map.ownership.map(o => o.subject);
    
    return subjects.map(s => {
      const ownership = map.ownership.find(o => o.subject === s);
      const criticality = map.criticality.find(c => c.subject === s);
      const metadata = getMetadata(map, s);
      
      return {
        subject: s,
        ownership: ownership ? {
          owners: ownership.owners,
          backup: ownership.backup,
        } : undefined,
        criticality: criticality ? {
          level: criticality.level,
        } : undefined,
        metadata,
      };
    });
  }

  // Resolve the subject
  const resolvedSubject = resolveSubject(map, subject);
  if (!resolvedSubject) {
    throw new Error(`Subject not found: ${subject}`);
  }

  // Look up ownership and criticality
  const ownership = map.ownership.find(o => o.subject === resolvedSubject);
  const criticality = map.criticality.find(c => c.subject === resolvedSubject);
  const metadata = getMetadata(map, resolvedSubject);

  return {
    subject: resolvedSubject,
    ownership: ownership ? {
      owners: ownership.owners,
      backup: ownership.backup,
    } : undefined,
    criticality: criticality ? {
      level: criticality.level,
    } : undefined,
    metadata,
  };
}
