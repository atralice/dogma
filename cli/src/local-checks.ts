import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { hostname } from 'os';
import { join } from 'path';
import type { Requirement } from '@appmap/core';

// Local checks of the environment requirements (spec 5e, 5j): present, missing or wrong version. Never a value and never
// command output: only the requirement id and its status leave this file.

export type CheckStatus = 'present' | 'missing' | 'wrong-version' | 'unknown';
export interface CheckResult {
  id: string;
  status: CheckStatus;
}

const ENV_FILES = ['.env', '.env.local', 'web/.env.local'];

/** The variable names set in a .env file. Each line is cut at `=` at once: a value is never kept. */
export function envFileNames(text: string): Set<string> {
  const names = new Set<string>();
  for (const line of text.split('\n')) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (m) names.add(m[1]);
  }
  return names;
}

/** The first version number in a text: `v22.4.1` gives [22, 4, 1]. */
export function firstVersion(text: string): number[] | null {
  const m = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(text);
  return m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)] : null;
}

/** True when `found` meets `wanted`: `22.x` (the same major), `>=2.40` (at least), or `16` (that major). */
export function versionOk(found: number[], wanted: string): boolean {
  const w = wanted.trim();
  const atLeast = w.startsWith('>=');
  const want = firstVersion(w);
  if (!want) return true;
  if (!atLeast) {
    const parts = w.replace(/^v/, '').split('.').filter((p) => p !== 'x' && p !== '*');
    return parts.every((p, i) => Number(p) === found[i]);
  }
  for (let i = 0; i < 3; i++) {
    if (found[i] !== want[i]) return found[i] > want[i];
  }
  return true;
}

export type Runner = (command: string) => { ok: boolean; output: string };

/** Runs a check command in the repo with a 10 s limit. Its output stays here. */
export const shellRunner = (cwd: string): Runner => (command) => {
  const r = spawnSync(command, { cwd, shell: true, encoding: 'utf-8', timeout: 10_000, stdio: ['ignore', 'pipe', 'pipe'] });
  return { ok: r.status === 0, output: `${r.stdout ?? ''}\n${r.stderr ?? ''}` };
};

export function runChecks(root: string, items: readonly Requirement[], env: NodeJS.ProcessEnv = process.env, run: Runner = shellRunner(root)): CheckResult[] {
  const fileNames = new Set<string>();
  for (const f of ENV_FILES) {
    const p = join(root, f);
    if (existsSync(p)) for (const n of envFileNames(readFileSync(p, 'utf-8'))) fileNames.add(n);
  }
  return items.map((r): CheckResult => {
    if (r.kind === 'env' && !r.check) return { id: r.id, status: env[r.name] !== undefined || fileNames.has(r.name) ? 'present' : 'missing' };
    if (!r.check) return { id: r.id, status: 'unknown' };
    const { ok, output } = run(r.check);
    if (!ok) return { id: r.id, status: 'missing' };
    if (r.kind === 'cli' && r.version) {
      const found = firstVersion(output);
      if (found && !versionOk(found, r.version)) return { id: r.id, status: 'wrong-version' };
    }
    return { id: r.id, status: 'present' };
  });
}

/** This machine, as a short hash of its host name: the page can say "this machine" without the name. */
export const machineId = (name: string = hostname()) => createHash('sha256').update(`appmap:${name}`).digest('hex').slice(0, 12);
