import { execFileSync } from 'child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join, relative, resolve, sep } from 'path';
import {
  loadMap,
  validate as coreValidate,
  pack as corePack,
  index as coreIndex,
  checkFiles,
  proofTemplate,
  agentsBlock,
  upsertAgentsBlock,
  DEFAULT_CLI
} from '@appmap/core';
import type { AppMap, CheckResult, MapIndex, Pack, ValidationResult } from '@appmap/core';
import { NodeFSAdapter } from './fs-adapter.js';

const NOT_FOUND = '.map/ directory not found (searched up from current directory)';

/** The nearest `.map/` at or above `start`. */
function findMapDir(start: string): string | null {
  for (let dir = start; ; dir = dirname(dir)) {
    if (existsSync(join(dir, '.map'))) return join(dir, '.map');
    if (dirname(dir) === dir) return null;
  }
}

export interface Loaded {
  map: AppMap;
  /** The repo root: the directory that holds `.map/`. */
  root: string;
}

export async function load(cwd: string): Promise<Loaded> {
  const mapDir = findMapDir(cwd);
  if (!mapDir) throw new Error(NOT_FOUND);
  return { map: await loadMap(new NodeFSAdapter(), mapDir), root: dirname(mapDir) };
}

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', '.next', 'build', 'coverage']);

/** Repo-relative paths of tracked and untracked (not ignored) files. Walks the disk when git is not available. */
export function listFiles(root: string): string[] {
  try {
    const out = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard', '-z'], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64 * 1024 * 1024
    });
    return out.split('\0').filter(Boolean);
  } catch {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name));
        } else files.push(relative(root, join(dir, entry.name)).split(sep).join('/'));
      }
    };
    walk(root);
    return files;
  }
}

export async function validate(cwd: string): Promise<ValidationResult> {
  if (!findMapDir(cwd)) return { errors: [NOT_FOUND], warnings: [], unmapped: [] };
  const { map, root } = await load(cwd);
  return coreValidate(map, { files: listFiles(root) });
}

export async function pack(cwd: string, target: string | null): Promise<{ map: AppMap; result: Pack | MapIndex }> {
  const { map } = await load(cwd);
  return { map, result: target ? corePack(map, target) : coreIndex(map) };
}

/** Control for files given relative to `cwd`. */
export async function check(cwd: string, files: string[]): Promise<{ map: AppMap; result: CheckResult }> {
  const { map, root } = await load(cwd);
  const rel = files.map(f => relative(root, resolve(cwd, f)).split(sep).join('/'));
  return { map, result: checkFiles(map, rel) };
}

function headCommit(root: string): string | undefined {
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

export async function proof(cwd: string, targets: string[], commit?: string): Promise<string> {
  const { map, root } = await load(cwd);
  return proofTemplate(map, targets, commit ?? headCommit(root));
}

/** The file the block goes in: the given one, else AGENTS.md or CLAUDE.md when one exists, else AGENTS.md. */
export function agentsFile(root: string, file?: string): string {
  if (file) return resolve(root, file);
  const found = ['AGENTS.md', 'CLAUDE.md'].find(f => existsSync(join(root, f)));
  return join(root, found ?? 'AGENTS.md');
}

/** Writes the block into the agents file and returns its path. */
export async function writeAgentsBlock(cwd: string, file?: string, cli: string = DEFAULT_CLI): Promise<string> {
  const { root } = await load(cwd);
  const path = agentsFile(root, file);
  const content = existsSync(path) ? readFileSync(path, 'utf-8') : '';
  writeFileSync(path, upsertAgentsBlock(content, agentsBlock(cli)));
  return path;
}
