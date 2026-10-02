import type { AppMap, VirtualFS } from './types.js';

const VALID_FEATURE_STATUS = ['candidate', 'building', 'shipped', 'deprecated'];
const VALID_SURFACE_STATUS = ['active', 'planned', 'deprecated'];
const VALID_ZONE_KIND = ['service', 'package', 'db', '3p'];
const VALID_DECISION_STATUS = ['confirmed', 'inferred', 'superseded'];
const VALID_CRITICALITY_LEVEL = ['critical', 'standard', 'experimental'];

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

export interface ValidationResult {
  errors: string[];
  warnings: string[];
}

export async function validate(map: AppMap, fs: VirtualFS, basePath: string = ''): Promise<ValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  
  errors.push(...map.errors.map(e => `${e.file}: ${e.error}`));
  
  const config = map.config;
  
  check(errors, '.map/appmap.yaml', 'schema_version', !!config.schema_version, 'missing required field');
  if (config.schema_version && config.schema_version !== 3) {
    check(errors, '.map/appmap.yaml', 'schema_version', false, `expected 3, got ${config.schema_version}`);
  }
  check(errors, '.map/appmap.yaml', 'name', !!config.name, 'missing required field');
  
  if (config.description !== undefined) {
    if (typeof config.description !== 'string' || config.description.trim() === '') {
      check(errors, '.map/appmap.yaml', 'description', false, 'must be a non-empty string');
    } else if (config.description.length > 160) {
      warnings.push('.map/appmap.yaml [description]: longer than 160 characters (should be one sentence)');
    }
  }

  /** id → file of the first item with that id; reports missing and duplicate ids. */
  const collectIds = (items: ReadonlyArray<{ file: string; data: { id: string } }>) => {
    const ids = new Map<string, string>();
    for (const { file, data } of items) {
      if (!data.id) check(errors, file, 'id', false, 'missing required field');
      else if (ids.has(data.id)) check(errors, file, 'id', false, `duplicate id "${data.id}" (also in ${ids.get(data.id)})`);
      else ids.set(data.id, file);
    }
    return ids;
  };
  const surfaceIds = collectIds(map.surfaces);
  const featureIds = collectIds(map.features);
  const zoneIds = collectIds(map.zones);
  collectIds(map.decisions);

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
        const subjectError = await validateSubject(subject, surfaceIds, featureIds, zoneIds, fs, basePath);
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
      const subjectError = await validateSubject(entry.subject, surfaceIds, featureIds, zoneIds, fs, basePath);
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
      const subjectError = await validateSubject(entry.subject, surfaceIds, featureIds, zoneIds, fs, basePath);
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

  return { errors, warnings };
}

async function validateSubject(
  subject: string,
  surfaceIds: Map<string, string>,
  featureIds: Map<string, string>,
  zoneIds: Map<string, string>,
  fs: VirtualFS,
  basePath: string
): Promise<string | null> {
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
      const patternPath = basePath ? `${basePath}/patterns/${id}.md` : `patterns/${id}.md`;
      if (!(await fs.exists(patternPath))) {
        return `references unknown pattern "${id}" (.map/patterns/${id}.md not found)`;
      }
      break;
  }

  return null;
}
