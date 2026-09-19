import * as fs from 'fs';
import * as path from 'path';
import yaml from 'js-yaml';
import type {
  AppMapConfig,
  AppMapData,
  Flow,
  Decision,
  Region,
  Ownership,
  Criticality,
  CapabilityConfig,
  CLI,
} from '../types.js';

interface LoadResult<T> {
  items: Map<string, T>;
  errors: string[];
  warnings: string[];
}

export class MapLoader {
  private mapDir: string;

  constructor(repoRoot: string = process.cwd()) {
    this.mapDir = path.join(repoRoot, '.map');
  }

  exists(): boolean {
    return fs.existsSync(this.mapDir) && fs.statSync(this.mapDir).isDirectory();
  }

  load(): AppMapData {
    if (!this.exists()) {
      throw new Error(`.map directory not found in ${path.dirname(this.mapDir)}`);
    }

    return {
      config: this.loadConfig(),
      flows: this.loadDir<Flow>('flows'),
      decisions: this.loadDir<Decision>('decisions'),
      regions: this.loadDir<Region>('regions'),
      ownership: this.loadOwnership(),
      criticality: this.loadCriticality(),
      caps: this.loadCaps(),
      clis: this.loadCLIs(),
    };
  }

  private loadYaml<T>(filePath: string): T {
    const fullPath = path.join(this.mapDir, filePath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Required file not found: ${filePath}`);
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    try {
      const result = yaml.load(content);
      if (result === null) {
        throw new Error(`File is empty or contains only comments: ${filePath}`);
      }
      return result as T;
    } catch (error) {
      throw new Error(`Failed to parse ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private loadYamlOptional<T>(filePath: string, defaultValue: T): T {
    const fullPath = path.join(this.mapDir, filePath);
    if (!fs.existsSync(fullPath)) {
      return defaultValue;
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    try {
      const result = yaml.load(content);
      if (result === null) {
        return defaultValue;
      }
      return result as T;
    } catch (error) {
      console.warn(`Warning: Failed to parse ${filePath}, using default: ${error instanceof Error ? error.message : String(error)}`);
      return defaultValue;
    }
  }

  private loadConfig(): AppMapConfig {
    return this.loadYaml<AppMapConfig>('appmap.yaml');
  }

  private loadDir<T extends { id: string }>(dirName: string): Map<string, T> {
    const dirPath = path.join(this.mapDir, dirName);
    const items = new Map<string, T>();
    const seenIds = new Set<string>();

    if (!fs.existsSync(dirPath)) {
      return items;
    }

    const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    
    for (const file of files) {
      const filePath = `${dirName}/${file}`;
      try {
        const item = this.loadYaml<T>(filePath);
        
        if (!item || typeof item !== 'object' || !('id' in item) || !item.id) {
          console.warn(`Warning: ${filePath} missing required 'id' field, skipping`);
          continue;
        }

        if (seenIds.has(item.id)) {
          console.warn(`Warning: Duplicate id '${item.id}' in ${filePath}, overwriting previous entry`);
        }

        seenIds.add(item.id);
        items.set(item.id, item);
      } catch (error) {
        console.warn(`Warning: Failed to load ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    return items;
  }

  private loadOwnership(): Ownership[] {
    return this.loadYamlOptional<Ownership[]>('ownership.yaml', []);
  }

  private loadCriticality(): Criticality[] {
    return this.loadYamlOptional<Criticality[]>('criticality.yaml', []);
  }

  private loadCaps(): CapabilityConfig {
    return this.loadYamlOptional<CapabilityConfig>('tooling/caps.yaml', { roles: {} });
  }

  private loadCLIs(): CLI[] {
    return this.loadYamlOptional<CLI[]>('tooling/clis.yaml', []);
  }

  findOwnership(subject: string, data: AppMapData): Ownership | undefined {
    return data.ownership.find(o => o.subject === subject);
  }

  findCriticality(subject: string, data: AppMapData): Criticality | undefined {
    return data.criticality.find(c => c.subject === subject);
  }

  getRoleCaps(role: string, data: AppMapData): string[] | undefined {
    if (!(role in data.caps.roles)) {
      return undefined;
    }
    return data.caps.roles[role];
  }
}
