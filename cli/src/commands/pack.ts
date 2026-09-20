import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { parse } from 'yaml';
import type { Flow, Decision, Region } from '../schema.js';

interface PackOutput {
  flows: Flow[];
  decisions: Decision[];
  regions: Region[];
  metadata: {
    packed_at: string;
    filter?: string;
  };
}

export async function packCommand(mapDir: string, args: string[]): Promise<void> {
  const flowId = args[0];
  
  try {
    const pack = await buildPack(mapDir, flowId);
    
    console.log(JSON.stringify(pack, null, 2));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('.map/ directory not found. Run this command from a repository with AppMap data.');
    }
    throw error;
  }
}

async function buildPack(mapDir: string, flowId?: string): Promise<PackOutput> {
  const flows = await loadFlows(mapDir, flowId);
  const decisions = await loadDecisions(mapDir, flowId ? flows : undefined);
  const regions = await loadRegions(mapDir, flows);
  
  return {
    flows,
    decisions,
    regions,
    metadata: {
      packed_at: new Date().toISOString(),
      ...(flowId && { filter: `flow:${flowId}` })
    }
  };
}

async function loadFlows(mapDir: string, flowId?: string): Promise<Flow[]> {
  const flowsDir = join(mapDir, 'flows');
  const flows: Flow[] = [];
  
  try {
    const files = await readdir(flowsDir);
    const yamlFiles = files.filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    
    for (const file of yamlFiles) {
      const filePath = join(flowsDir, file);
      const content = await readFile(filePath, 'utf-8');
      const flow = parse(content) as Flow;
      
      if (flowId) {
        if (flow.id === flowId) {
          flows.push(flow);
        }
      } else {
        if (flow.status === 'confirmed') {
          flows.push(flow);
        }
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
  
  if (flowId && flows.length === 0) {
    throw new Error(`Flow not found: ${flowId}`);
  }
  
  return flows;
}

async function loadDecisions(mapDir: string, flows?: Flow[]): Promise<Decision[]> {
  const decisionsDir = join(mapDir, 'decisions');
  const decisions: Decision[] = [];
  
  const flowIds = flows ? new Set(flows.map(f => f.id)) : null;
  const regionIds = flows ? new Set(flows.flatMap(f => f.regions)) : null;
  
  try {
    const files = await readdir(decisionsDir);
    const yamlFiles = files.filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    
    for (const file of yamlFiles) {
      const filePath = join(decisionsDir, file);
      const content = await readFile(filePath, 'utf-8');
      const decision = parse(content) as Decision;
      
      if (decision.status !== 'confirmed') {
        continue;
      }
      
      if (!flows) {
        decisions.push(decision);
        continue;
      }
      
      if (decision.scope === 'workspace') {
        decisions.push(decision);
        continue;
      }
      
      const isRelated = decision.subjects.some(subject => {
        if (subject.startsWith('flow:')) {
          const id = subject.substring(5);
          return flowIds?.has(id);
        }
        if (subject.startsWith('region:')) {
          const id = subject.substring(7);
          return regionIds?.has(id);
        }
        return false;
      });
      
      if (isRelated) {
        decisions.push(decision);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
  
  return decisions;
}

async function loadRegions(mapDir: string, flows: Flow[]): Promise<Region[]> {
  const regionsDir = join(mapDir, 'regions');
  const regions: Region[] = [];
  
  const regionIds = new Set(flows.flatMap(f => f.regions));
  
  if (regionIds.size === 0) {
    return regions;
  }
  
  try {
    const files = await readdir(regionsDir);
    const yamlFiles = files.filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    
    for (const file of yamlFiles) {
      const filePath = join(regionsDir, file);
      const content = await readFile(filePath, 'utf-8');
      const region = parse(content) as Region;
      
      if (regionIds.has(region.id)) {
        regions.push(region);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
  
  return regions;
}
