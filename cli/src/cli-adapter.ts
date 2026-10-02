import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { loadMap, pack as corePack, whoowns as coreWhoowns, validate as coreValidate } from '@appmap/core';
import type { PackResult, WhoOwnsResult, ValidationResult } from '@appmap/core';
import { NodeFSAdapter } from './fs-adapter.js';

const NOT_FOUND = '.map/ directory not found (searched up from current directory)';

/** The nearest `.map/` at or above `start`. */
function findMapDir(start: string): string | null {
  for (let dir = start; ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.map'))) return join(dir, '.map');
    if (dirname(dir) === dir) return null;
  }
}

async function loadNearest(cwd: string) {
  const mapDir = findMapDir(cwd);
  if (!mapDir) throw new Error(NOT_FOUND);
  const fs = new NodeFSAdapter();
  return { fs, mapDir, map: await loadMap(fs, mapDir) };
}

export async function validate(cwd: string): Promise<ValidationResult> {
  if (!findMapDir(cwd)) return { errors: [NOT_FOUND], warnings: [] };
  const { fs, mapDir, map } = await loadNearest(cwd);
  return coreValidate(map, fs, mapDir);
}

export async function pack(cwd: string, target: string | null): Promise<PackResult> {
  return corePack((await loadNearest(cwd)).map, target);
}

export async function whoowns(cwd: string, subject: string | null): Promise<WhoOwnsResult | WhoOwnsResult[]> {
  return coreWhoowns((await loadNearest(cwd)).map, subject);
}
