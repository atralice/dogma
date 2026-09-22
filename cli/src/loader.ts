import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, extname, basename } from 'path';
import yaml from 'js-yaml';
import type {
  AppMapConfig,
  Surface,
  Feature,
  Zone,
  Decision,
  OwnershipEntry,
  CriticalityEntry,
  LoadedFile,
  LoadError
} from './types.js';

export interface AppMap {
  config: AppMapConfig;
  surfaces: LoadedFile<Surface>[];
  features: LoadedFile<Feature>[];
  zones: LoadedFile<Zone>[];
  decisions: LoadedFile<Decision>[];
  ownership: OwnershipEntry[];
  criticality: CriticalityEntry[];
  errors: LoadError[];
}

export function loadMap(mapDir: string): AppMap {
  const errors: LoadError[] = [];
  
  const configPath = join(mapDir, 'appmap.yaml');
  let config: AppMapConfig | null = null;
  
  if (!existsSync(configPath)) {
    errors.push({ file: '.map/appmap.yaml', error: 'file not found', fatal: true });
  } else {
    try {
      const content = readFileSync(configPath, 'utf-8');
      config = yaml.load(content) as AppMapConfig;
    } catch (error) {
      errors.push({ 
        file: '.map/appmap.yaml', 
        error: error instanceof Error ? error.message : String(error),
        fatal: true
      });
    }
  }
  
  if (!config) {
    return {
      config: { schema_version: 0, name: '', github: null, modes: [] },
      surfaces: [],
      features: [],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors
    };
  }

  const surfacesResult = loadYamlDir<Surface>(join(mapDir, 'surfaces'), 'surfaces');
  const featuresResult = loadYamlDir<Feature>(join(mapDir, 'features'), 'features');
  const zonesResult = loadYamlDir<Zone>(join(mapDir, 'zones'), 'zones');
  const decisionsResult = loadYamlDir<Decision>(join(mapDir, 'decisions'), 'decisions');
  
  errors.push(...surfacesResult.errors);
  errors.push(...featuresResult.errors);
  errors.push(...zonesResult.errors);
  errors.push(...decisionsResult.errors);

  const ownershipResult = loadListFile<OwnershipEntry>(join(mapDir, 'ownership.yaml'), 'ownership.yaml');
  const criticalityResult = loadListFile<CriticalityEntry>(join(mapDir, 'criticality.yaml'), 'criticality.yaml');
  
  errors.push(...ownershipResult.errors);
  errors.push(...criticalityResult.errors);

  return {
    config,
    surfaces: surfacesResult.items,
    features: featuresResult.items,
    zones: zonesResult.items,
    decisions: decisionsResult.items,
    ownership: ownershipResult.data,
    criticality: criticalityResult.data,
    errors
  };
}

function loadYamlDir<T extends { id: string }>(dir: string, subdir: string): { items: LoadedFile<T>[]; errors: LoadError[] } {
  const items: LoadedFile<T>[] = [];
  const errors: LoadError[] = [];
  
  if (!existsSync(dir)) {
    return { items, errors };
  }
  
  const files = readdirSync(dir).filter(f => extname(f) === '.yaml' || extname(f) === '.yml');
  
  for (const file of files) {
    const filePath = join(dir, file);
    const relPath = `${subdir}/${file}`;
    
    try {
      const content = readFileSync(filePath, 'utf-8');
      const data = yaml.load(content) as T;
      
      if (!data) {
        errors.push({ file: relPath, error: 'empty or invalid YAML', fatal: true });
        continue;
      }
      
      const expectedId = basename(file, extname(file));
      if (data.id && data.id !== expectedId) {
        errors.push({ 
          file: relPath, 
          error: `id "${data.id}" does not match filename "${expectedId}"`,
          fatal: false
        });
        // Still add the item so validation can catch duplicates
      }
      
      items.push({ file: relPath, data });
    } catch (error) {
      errors.push({ 
        file: relPath, 
        error: error instanceof Error ? error.message : String(error),
        fatal: true
      });
    }
  }
  
  return { items, errors };
}

function loadListFile<T>(filePath: string, fileName: string): { data: T[]; errors: LoadError[] } {
  const errors: LoadError[] = [];
  
  if (!existsSync(filePath)) {
    return { data: [], errors: [] };
  }
  
  try {
    const content = readFileSync(filePath, 'utf-8');
    const parsed = yaml.load(content);
    
    if (!parsed) {
      return { data: [], errors: [] };
    }
    
    if (!Array.isArray(parsed)) {
      errors.push({ 
        file: fileName, 
        error: 'expected array, got ' + typeof parsed,
        fatal: false
      });
      return { data: [], errors };
    }
    
    return { data: parsed as T[], errors: [] };
  } catch (error) {
    errors.push({ 
      file: fileName, 
      error: error instanceof Error ? error.message : String(error),
      fatal: true
    });
    return { data: [], errors };
  }
}
