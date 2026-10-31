import { execFileSync, spawnSync } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, resolve } from 'path';
import { DEFAULT_CLI, LOCAL_CLI, LOCAL_CLI_PATH } from '@appmap/core';
import { bundlePath, findMapDir } from './cli-adapter.js';
import { BUILD_ID } from './version.js';

// A repo runs its own copy of the CLI (D-57), so nothing tells it when AppMap has a newer one. `map validate` asks the
// latest copy for its build id and warns when it differs. `map update` replaces the repo's copy.

const LATEST = ['npx', '-y', '--prefer-online', DEFAULT_CLI.replace('npx -y ', '')];
const DAY = 24 * 3600 * 1000;
const cache = join(tmpdir(), 'appmap-latest-build.json');

/** The build id in the output of `map --version`: "0.2.0 (build 1a2b3c4d)". */
export const parseBuild = (out: string) => out.match(/\(build ([0-9a-f]{8})\)/)?.[1] ?? null;

/** The build id of the latest CLI, or null when it cannot be read (offline, no access). Asked once a day. */
function latestBuild(): string | null {
  try {
    const saved = JSON.parse(readFileSync(cache, 'utf-8')) as { at: number; build: string | null };
    if (Date.now() - saved.at < DAY) return saved.build;
  } catch {}
  let build: string | null = null;
  try {
    build = parseBuild(execFileSync(LATEST[0], [...LATEST.slice(1), '--version'], { encoding: 'utf-8', timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch {}
  try {
    writeFileSync(cache, JSON.stringify({ at: Date.now(), build }));
  } catch {}
  return build;
}

/** A warning when this repo's own copy of the CLI is not the latest. Only the repo's copy asks: a dev build never does. */
export function staleCliWarning(cwd: string): string | null {
  const mapDir = findMapDir(cwd);
  if (!mapDir || resolve(bundlePath()) !== resolve(join(dirname(mapDir), LOCAL_CLI_PATH)) || BUILD_ID === 'dev') return null;
  const latest = latestBuild();
  if (!latest || latest === BUILD_ID) return null;
  return `This repo's AppMap CLI (build ${BUILD_ID}) is not the latest (build ${latest}). Run \`${LOCAL_CLI} update\`, then commit ${LOCAL_CLI_PATH} and the AppMap block.`;
}

/** Runs `init` from the latest CLI: it copies itself to `.map/bin/` and rewrites the AppMap block. Returns the exit code. */
export function update(cwd: string): number {
  if (!existsSync(join(cwd, '.map')) && !findMapDir(cwd)) throw new Error(`.map/ directory not found. To start one, run \`${DEFAULT_CLI} init\``);
  const run = spawnSync(LATEST[0], [...LATEST.slice(1), 'init'], { cwd, stdio: 'inherit' });
  try {
    writeFileSync(cache, JSON.stringify({ at: Date.now(), build: null }));
  } catch {}
  if (run.status === 0) console.log(`Was build ${BUILD_ID}. Commit ${LOCAL_CLI_PATH} and the AppMap block.`);
  return run.status ?? 1;
}
