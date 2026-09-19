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

export class MapLoader {
  private mapDir: string;

  constructor(repoRoot: string = process.cwd()) {
    this.mapDir = path.join(repoRoot, '.map');
  }

  /**
   * Check if the .map directory exists
   */
  exists(): boolean {
    return fs.existsSync(this.mapDir) && fs.statSync(this.mapDir).isDirectory();
  }

  /**
   * Load all map data
   */
  load(): AppMapData {
    if (!this.exists()) {
      throw new Error(`.map directory not found in ${path.dirname(this.mapDir)}`);
    }

    return {
      config: this.loadConfig(),
      flows: this.loadFlows(),
      decisions: this.loadDecisions(),
      regions: this.loadRegions(),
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
    return yaml.load(content) as T;
  }

  private loadYamlOptional<T>(filePath: string, defaultValue: T): T {
    const fullPath = path.join(this.mapDir, filePath);
    if (!fs.existsSync(fullPath)) {
      return defaultValue;
    }
    const content = fs.readFileSync(fullPath, 'utf8');
    return yaml.load(content) as T;
  }

  private loadConfig(): AppMapConfig {
    return this.loadYaml<AppMapConfig>('appmap.yaml');
  }

  private loadFlows(): Map<string, Flow> {
    const flowsDir = path.join(this.mapDir, 'flows');
    const flows = new Map<string, Flow>();

    if (!fs.existsSync(flowsDir)) {
      return flows;
    }

    const files = fs.readdirSync(flowsDir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    for (const file of files) {
      const flow = this.loadYaml<Flow>(`flows/${file}`);
      flows.set(flow.id, flow);
    }

    return flows;
  }

  private loadDecisions(): Map<string, Decision> {
    const decisionsDir = path.join(this.mapDir, 'decisions');
    const decisions = new Map<string, Decision>();

    if (!fs.existsSync(decisionsDir)) {
      return decisions;
    }

    const files = fs.readdirSync(decisionsDir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    for (const file of files) {
      const decision = this.loadYaml<Decision>(`decisions/${file}`);
      decisions.set(decision.id, decision);
    }

    return decisions;
  }

  private loadRegions(): Map<string, Region> {
    const regionsDir = path.join(this.mapDir, 'regions');
    const regions = new Map<string, Region>();

    if (!fs.existsSync(regionsDir)) {
      return regions;
    }

    const files = fs.readdirSync(regionsDir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    for (const file of files) {
      const region = this.loadYaml<Region>(`regions/${file}`);
      regions.set(region.id, region);
    }

    return regions;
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

  /**
   * Find ownership for a subject (e.g., "flow:checkout" or "region:orders-svc")
   */
  findOwnership(subject: string, data: AppMapData): Ownership | undefined {
    return data.ownership.find(o => o.subject === subject);
  }

  /**
   * Find criticality for a subject
   */
  findCriticality(subject: string, data: AppMapData): Criticality | undefined {
    return data.criticality.find(c => c.subject === subject);
  }

  /**
   * Get capabilities for a role
   */
  getRoleCaps(role: string, data: AppMapData): string[] {
    return data.caps.roles[role] || [];
  }
}
