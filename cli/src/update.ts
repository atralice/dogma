import { execFileSync, spawnSync } from 'child_process';
import { readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { DEFAULT_CLI, LOCAL_CLI, LOCAL_CLI_PATH, PACKAGE_SPEC } from '@appmap/core';
import { bundlePath, findMapDir } from './cli-adapter.js';
import { BUILD_ID } from './version.js';

// A repo runs its own copy of the CLI (D-57), so nothing tells it when AppMap has a newer one. `map validate` asks the
// latest copy for its build id and warns when it differs. `map update` replaces the repo's copy.

const NPX = ['npx', '-y', '--prefer-online', PACKAGE_SPEC];
const DAY = 24 * 3600 * 1000;
const CACHE = join(tmpdir(), 'appmap-latest-build.json');

/** The build id in the output of `map --version`: "0.2.0 (build 1a2b3c4d)". */
export const parseBuild = (out: string) => out.match(/\(build ([0-9a-f]{8})\)/)?.[1] ?? null;

const askLatest = () => parseBuild(execFileSync(NPX[0], [...NPX.slice(1), '--version'], { encoding: 'utf-8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }));

/** The build id of the latest CLI, or null when it cannot be read (offline, no access). Asked once a day. */
export function latestBuild(cache = CACHE, ask: () => string | null = askLatest): string | null {
  try {
    const saved = JSON.parse(readFileSync(cache, 'utf-8')) as { at: number; build: string | null };
    if (Date.now() - saved.at < DAY) return saved.build;
  } catch {}
  let build: string | null = null;
  try {
    build = ask();
  } catch {}
  try {
    writeFileSync(cache, JSON.stringify({ at: Date.now(), build }));
  } catch {}
  return build;
}

/**
 * A warning when this repo's own copy of the CLI is not the latest. Only the repo's copy asks, and not in CI: a dev
 * build never asks, and a clean CI runner would wait for the network on each run. A build id is a hash, so it cannot
 * tell an older copy from a newer one.
 */
export function staleCliWarning(cwd: string): string | null {
  const mapDir = findMapDir(cwd);
  if (!mapDir || process.env.CI || resolve(bundlePath()) !== resolve(join(dirname(mapDir), LOCAL_CLI_PATH))) return null;
  const latest = latestBuild();
  return !latest || latest === BUILD_ID
    ? null
    : `This repo's AppMap CLI (build ${BUILD_ID}) differs from the latest on main (build ${latest}). If yours is the older one, run \`${LOCAL_CLI} update\`, then commit ${LOCAL_CLI_PATH} and the AppMap block.`;
}

/** Runs `init` from the latest CLI: it copies itself to `.map/bin/` and rewrites the AppMap block. Returns the exit code. */
export function update(cwd: string): number {
  if (!findMapDir(cwd)) throw new Error(`.map/ directory not found. To start one, run \`${DEFAULT_CLI} init\``);
  const run = spawnSync(NPX[0], [...NPX.slice(1), 'init'], { cwd, stdio: 'inherit' });
  rmSync(CACHE, { force: true });
  if (run.status === 0) console.log(`Was build ${BUILD_ID}. Run \`${LOCAL_CLI} --version\` for the new one, then commit ${LOCAL_CLI_PATH} and the AppMap block.`);
  return run.status ?? 1;
}
