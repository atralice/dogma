import { existsSync } from 'fs';
import { join } from 'path';
import { NodeFSAdapter, loadMap, pack as corePack, whoowns as coreWhoowns, validate as coreValidate } from '@appmap/core';
import type { PackResult, WhoOwnsResult } from '@appmap/core';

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

export async function validate(cwd: string): Promise<string[]> {
  const mapDir = findMapDir(cwd);
  if (!mapDir) {
    return ['.map/ directory not found (searched up from current directory)'];
  }

  const fs = new NodeFSAdapter();
  const map = await loadMap(fs, mapDir);
  return coreValidate(map, fs, mapDir);
}

export async function pack(cwd: string, target: string | null): Promise<PackResult> {
  const mapDir = findMapDir(cwd);
  if (!mapDir) {
    throw new Error('.map/ directory not found (searched up from current directory)');
  }

  const fs = new NodeFSAdapter();
  const map = await loadMap(fs, mapDir);
  return corePack(map, target);
}

export async function whoowns(cwd: string, subject: string | null): Promise<WhoOwnsResult | WhoOwnsResult[]> {
  const mapDir = findMapDir(cwd);
  if (!mapDir) {
    throw new Error('.map/ directory not found (searched up from current directory)');
  }

  const fs = new NodeFSAdapter();
  const map = await loadMap(fs, mapDir);
  return coreWhoowns(map, subject);
}
