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

export interface LoadStats {
  failed: number;
  duplicates: number;
  missingIds: number;
}

export interface FileLoadStats {
  failed: number;
}

export class MapLoader {
  private mapDir: string;
  public loadStats: {
    flows: LoadStats;
    decisions: LoadStats;
    regions: LoadStats;
    files: FileLoadStats;
  };

  constructor(repoRoot: string = process.cwd()) {
    this.mapDir = path.join(repoRoot, '.map');
    this.loadStats = {
      flows: { failed: 0, duplicates: 0, missingIds: 0 },
      decisions: { failed: 0, duplicates: 0, missingIds: 0 },
      regions: { failed: 0, duplicates: 0, missingIds: 0 },
      files: { failed: 0 },
    };
  }

  exists(): boolean {
    return fs.existsSync(this.mapDir) && fs.statSync(this.mapDir).isDirectory();
  }

  load(): AppMapData {
    if (!this.exists()) {
      throw new Error(`.map directory not found in ${path.dirname(this.mapDir)}`);
    }

    // Reset counters for each load() call
    this.loadStats.flows = { failed: 0, duplicates: 0, missingIds: 0 };
    this.loadStats.decisions = { failed: 0, duplicates: 0, missingIds: 0 };
    this.loadStats.regions = { failed: 0, duplicates: 0, missingIds: 0 };
    this.loadStats.files = { failed: 0 };

    return {
      config: this.loadConfig(),
      flows: this.loadDir<Flow>('flows', this.loadStats.flows),
      decisions: this.loadDir<Decision>('decisions', this.loadStats.decisions),
      regions: this.loadDir<Region>('regions', this.loadStats.regions),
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
    
    let result: unknown;
    try {
      result = yaml.load(content);
    } catch (error) {
      throw new Error(`Failed to parse ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    }
    
    if (result === null) {
      throw new Error(`File is empty or contains only comments`);
    }
    
    return result as T;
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
      this.loadStats.files.failed++;
      return defaultValue;
    }
  }

  private loadConfig(): AppMapConfig {
    return this.loadYaml<AppMapConfig>('appmap.yaml');
  }

  private loadDir<T extends { id: string }>(dirName: string, stats: LoadStats): Map<string, T> {
    const dirPath = path.join(this.mapDir, dirName);
    const items = new Map<string, T>();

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
          stats.missingIds++;
          continue;
        }

        if (items.has(item.id)) {
          console.warn(`Warning: Duplicate id '${item.id}' in ${filePath}, overwriting previous entry`);
          stats.duplicates++;
        }

        items.set(item.id, item);
      } catch (error) {
        console.warn(`Warning: Failed to load ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
        stats.failed++;
      }
    }

    return items;
  }

  private loadOwnership(): Ownership[] {
    const result = this.loadYamlOptional<Ownership[]>('ownership.yaml', []);
    if (!Array.isArray(result)) {
      console.warn('Warning: ownership.yaml is not an array, using default');
      this.loadStats.files.failed++;
      return [];
    }
    return result;
  }

  private loadCriticality(): Criticality[] {
    const result = this.loadYamlOptional<Criticality[]>('criticality.yaml', []);
    if (!Array.isArray(result)) {
      console.warn('Warning: criticality.yaml is not an array, using default');
      this.loadStats.files.failed++;
      return [];
    }
    return result;
  }

  private loadCaps(): CapabilityConfig {
    const result = this.loadYamlOptional<CapabilityConfig>('tooling/caps.yaml', { roles: {} });
    if (!result || typeof result !== 'object' || !('roles' in result) || typeof result.roles !== 'object' || !result.roles || Array.isArray(result.roles)) {
      console.warn('Warning: caps.yaml missing roles object, using default');
      this.loadStats.files.failed++;
      return { roles: {} };
    }
    return result;
  }

  private loadCLIs(): CLI[] {
    const result = this.loadYamlOptional<CLI[]>('tooling/clis.yaml', []);
    if (!Array.isArray(result)) {
      console.warn('Warning: clis.yaml is not an array, using default');
      this.loadStats.files.failed++;
      return [];
    }
    return result;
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
