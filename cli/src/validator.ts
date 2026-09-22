import { existsSync } from 'fs';
import { join } from 'path';
import { loadMap } from './loader.js';

const VALID_FEATURE_STATUS = ['candidate', 'building', 'shipped', 'deprecated'];
const VALID_SURFACE_STATUS = ['active', 'planned', 'deprecated'];
const VALID_ZONE_KIND = ['service', 'package', 'db', '3p'];
const VALID_DECISION_STATUS = ['confirmed', 'inferred', 'superseded'];
const VALID_CRITICALITY_LEVEL = ['critical', 'standard', 'experimental'];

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

function check(
  errors: string[],
  file: string,
  field: string,
  condition: boolean,
  message: string
): void {
  if (!condition) {
    errors.push(`${file} [${field}]: ${message}`);
  }
}

function checkEnum<T>(
  errors: string[],
  file: string,
  field: string,
  value: T | undefined,
  validValues: readonly T[],
  required: boolean = false
): void {
  if (required && !value) {
    check(errors, file, field, false, 'missing required field');
  } else if (value && !validValues.includes(value)) {
    check(errors, file, field, false, `invalid value "${value}", expected one of: ${validValues.join(', ')}`);
  }
}

export function validate(cwd: string): string[] {
  const errors: string[] = [];
  
  const mapDir = findMapDir(cwd);
  if (!mapDir) {
    errors.push('.map/ directory not found (searched up from current directory)');
    return errors;
  }

  const map = loadMap(mapDir);
  
  errors.push(...map.errors.map(e => `${e.file}: ${e.error}`));
  
  const config = map.config;
  
  check(errors, '.map/appmap.yaml', 'schema_version', !!config.schema_version, 'missing required field');
  if (config.schema_version && config.schema_version !== 3) {
    check(errors, '.map/appmap.yaml', 'schema_version', false, `expected 3, got ${config.schema_version}`);
  }
  check(errors, '.map/appmap.yaml', 'name', !!config.name, 'missing required field');

  const surfaceIds = new Map<string, string>();
  const featureIds = new Map<string, string>();
  const zoneIds = new Map<string, string>();
  const decisionIds = new Map<string, string>();

  // Pass 1: Collect all IDs and check for duplicates
  for (const { file, data: surface } of map.surfaces) {
    if (!surface.id) {
      check(errors, file, 'id', false, 'missing required field');
    } else {
      if (surfaceIds.has(surface.id)) {
        check(errors, file, 'id', false, `duplicate id "${surface.id}" (also in ${surfaceIds.get(surface.id)})`);
      } else {
        surfaceIds.set(surface.id, file);
      }
    }
  }

  for (const { file, data: feature } of map.features) {
    if (!feature.id) {
      check(errors, file, 'id', false, 'missing required field');
    } else {
      if (featureIds.has(feature.id)) {
        check(errors, file, 'id', false, `duplicate id "${feature.id}" (also in ${featureIds.get(feature.id)})`);
      } else {
        featureIds.set(feature.id, file);
      }
    }
  }

  for (const { file, data: zone } of map.zones) {
    if (!zone.id) {
      check(errors, file, 'id', false, 'missing required field');
    } else {
      if (zoneIds.has(zone.id)) {
        check(errors, file, 'id', false, `duplicate id "${zone.id}" (also in ${zoneIds.get(zone.id)})`);
      } else {
        zoneIds.set(zone.id, file);
      }
    }
  }

  for (const { file, data: decision } of map.decisions) {
    if (!decision.id) {
      check(errors, file, 'id', false, 'missing required field');
    } else {
      if (decisionIds.has(decision.id)) {
        check(errors, file, 'id', false, `duplicate id "${decision.id}" (also in ${decisionIds.get(decision.id)})`);
      } else {
        decisionIds.set(decision.id, file);
      }
    }
  }

  // Pass 2: Validate fields and cross-references
  for (const { file, data: surface } of map.surfaces) {
    check(errors, file, 'title', !!surface.title, 'missing required field');
    check(errors, file, 'what', !!surface.what, 'missing required field');
    check(errors, file, 'owners', !!surface.owners && surface.owners.length > 0, 'missing required field or empty');
    checkEnum(errors, file, 'status', surface.status, VALID_SURFACE_STATUS);
  }

  for (const { file, data: feature } of map.features) {
    check(errors, file, 'surface', !!feature.surface, 'missing required field');
    if (feature.surface && !surfaceIds.has(feature.surface)) {
      check(errors, file, 'surface', false, `references unknown surface "${feature.surface}"`);
    }
    check(errors, file, 'title', !!feature.title, 'missing required field');
    check(errors, file, 'what', !!feature.what, 'missing required field');
    checkEnum(errors, file, 'status', feature.status, VALID_FEATURE_STATUS, true);
    check(errors, file, 'owners', !!feature.owners && feature.owners.length > 0, 'missing required field or empty');
    
    if (feature.zones) {
      for (const zoneId of feature.zones) {
        if (!zoneIds.has(zoneId)) {
          check(errors, file, 'zones', false, `references unknown zone "${zoneId}"`);
        }
      }
    }
    if (feature.depends_on) {
      for (const depId of feature.depends_on) {
        if (!featureIds.has(depId)) {
          check(errors, file, 'depends_on', false, `references unknown feature "${depId}"`);
        }
      }
    }
  }

  for (const { file, data: zone } of map.zones) {
    checkEnum(errors, file, 'kind', zone.kind, VALID_ZONE_KIND, true);
    check(errors, file, 'title', !!zone.title, 'missing required field');
    
    if (zone.deps) {
      for (const depId of zone.deps) {
        if (!zoneIds.has(depId)) {
          check(errors, file, 'deps', false, `references unknown zone "${depId}"`);
        }
      }
    }
  }

  for (const { file, data: decision } of map.decisions) {
    check(errors, file, 'subjects', !!decision.subjects && decision.subjects.length > 0, 'missing required field or empty');
    if (decision.subjects) {
      for (const subject of decision.subjects) {
        const subjectError = validateSubject(subject, surfaceIds, featureIds, zoneIds, mapDir);
        if (subjectError) {
          check(errors, file, 'subjects', false, subjectError);
        }
      }
    }
    checkEnum(errors, file, 'status', decision.status, VALID_DECISION_STATUS, true);
    check(errors, file, 'chosen', !!decision.chosen, 'missing required field');
    check(errors, file, 'rejected', !!decision.rejected, 'missing required field');
    check(errors, file, 'why_chosen', !!decision.why_chosen, 'missing required field');
    check(errors, file, 'why_rejected', !!decision.why_rejected, 'missing required field');
  }

  for (const entry of map.ownership) {
    if (!entry.subject) {
      errors.push('ownership.yaml: entry missing [subject] field');
    } else {
      const subjectError = validateSubject(entry.subject, surfaceIds, featureIds, zoneIds, mapDir);
      if (subjectError) {
        errors.push(`ownership.yaml [subject="${entry.subject}"]: ${subjectError}`);
      }
    }
    if (!entry.owners || entry.owners.length === 0) {
      errors.push(`ownership.yaml [subject="${entry.subject}"] [owners]: missing or empty`);
    }
  }

  for (const entry of map.criticality) {
    if (!entry.subject) {
      errors.push('criticality.yaml: entry missing [subject] field');
    } else {
      const subjectError = validateSubject(entry.subject, surfaceIds, featureIds, zoneIds, mapDir);
      if (subjectError) {
        errors.push(`criticality.yaml [subject="${entry.subject}"]: ${subjectError}`);
      }
    }
    if (!entry.level) {
      errors.push(`criticality.yaml [subject="${entry.subject}"] [level]: missing`);
    } else if (!VALID_CRITICALITY_LEVEL.includes(entry.level)) {
      errors.push(`criticality.yaml [subject="${entry.subject}"] [level]: invalid value "${entry.level}", expected one of: ${VALID_CRITICALITY_LEVEL.join(', ')}`);
    }
  }

  return errors;
}

function validateSubject(
  subject: string,
  surfaceIds: Map<string, string>,
  featureIds: Map<string, string>,
  zoneIds: Map<string, string>,
  mapDir: string
): string | null {
  if (subject === 'workspace') {
    return null;
  }

  const match = subject.match(/^(feature|surface|zone|pattern):(.+)$/);
  if (!match) {
    return `invalid subject format "${subject}", expected "type:id" or "workspace"`;
  }

  const [, type, id] = match;

  switch (type) {
    case 'feature':
      if (!featureIds.has(id)) {
        return `references unknown feature "${id}"`;
      }
      break;
    case 'surface':
      if (!surfaceIds.has(id)) {
        return `references unknown surface "${id}"`;
      }
      break;
    case 'zone':
      if (!zoneIds.has(id)) {
        return `references unknown zone "${id}"`;
      }
      break;
    case 'pattern':
      const patternFile = join(mapDir, 'patterns', `${id}.md`);
      if (!existsSync(patternFile)) {
        return `references unknown pattern "${id}" (.map/patterns/${id}.md not found)`;
      }
      break;
  }

  return null;
}
