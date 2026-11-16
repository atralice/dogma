import { execFileSync } from 'child_process';
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { basename, dirname, join, relative, resolve, sep } from 'path';
import { fileURLToPath } from 'url';
import {
  loadMap,
  validate as coreValidate,
  checkFiles,
  deciderLabel,
  proofTemplate,
  agentsBlock,
  upsertAgentsBlock,
  DEFAULT_CLI,
  LOCAL_CLI,
  LOCAL_CLI_PATH,
  askSteps
} from '@appmap/core';
import type { AppMap, CheckResult, ValidationResult } from '@appmap/core';
import { NodeFSAdapter } from './fs-adapter.js';
import { blueprintSource } from './blueprint.js';
import { branchUsage } from './usage.js';

const NOT_FOUND = `.map/ directory not found (searched up from current directory). To start one, run \`${DEFAULT_CLI} init\``;

/** The nearest `.map/` at or above `start`. */
export function findMapDir(start: string): string | null {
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

/** The folder that holds `.map/`, from any folder below it. */
export function repoRoot(cwd: string): string {
  const mapDir = findMapDir(cwd);
  if (!mapDir) throw new Error(NOT_FOUND);
  return dirname(mapDir);
}

export async function load(cwd: string): Promise<Loaded> {
  const mapDir = findMapDir(cwd);
  if (!mapDir) throw new Error(NOT_FOUND);
  const root = dirname(mapDir);
  return { map: await loadMap(new NodeFSAdapter(), mapDir, blueprintFs(root)), root };
}

/** The decisions of the blueprint, when the repo has one. With no blueprint, the map's own folder is read. */
export const blueprintFs = (root: string) => blueprintSource(root)?.fs;

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', '.next', 'build', 'coverage']);

/**
 * Repo-relative paths of the files on disk: tracked and untracked (not ignored), minus tracked files deleted
 * but not committed yet, so a dead pointer fails before the commit. Walks the disk when git is not available.
 */
export function listFiles(root: string): string[] {
  try {
    const git = (...args: string[]) =>
      execFileSync('git', ['-C', root, 'ls-files', ...args, '-z'], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 64 * 1024 * 1024
      }).split('\0').filter(Boolean);
    const deleted = new Set(git('-d'));
    return git('-co', '--exclude-standard').filter(f => !deleted.has(f));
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
  const result = coreValidate(map, { files: listFiles(root) });
  // The mark makes a copy of the repo with no blueprint fail loud (a CI checkout, a new clone).
  if (map.blueprint && map.config.decisions !== 'blueprint') result.errors.push('appmap.yaml [decisions]: this repo has a blueprint, and the map does not say so. Add `decisions: blueprint` to .map/appmap.yaml');
  return result;
}

/** Control for files given relative to `cwd`. */
export async function check(cwd: string, files: string[]): Promise<{ map: AppMap; result: CheckResult }> {
  const { map, root } = await load(cwd);
  const rel = files.map(f => relative(root, resolve(cwd, f)).split(sep).join('/'));
  return { map, result: checkFiles(map, rel) };
}

/** The part of a Claude Code PreToolUse hook payload that `hookDecision` reads. */
export interface HookInput {
  tool_input?: { file_path?: string; notebook_path?: string };
  cwd?: string;
}

export interface HookOutput {
  systemMessage?: string;
  hookSpecificOutput: {
    hookEventName: 'PreToolUse';
    permissionDecision?: 'ask' | 'deny';
    permissionDecisionReason?: string;
    additionalContext?: string;
  };
}

/** The warning for a map with a file that does not load (D-15). Null when every file loads. */
export function brokenMapWarning(map: AppMap): string | null {
  const fatal = map.errors.filter(e => e.fatal);
  if (fatal.length === 0) return null;
  const more = fatal.length > 1 ? `, +${fatal.length - 1} more` : '';
  return `AppMap: the map does not load (${fatal[0].file}: ${fatal[0].error.split('\n')[0]}${more}). Critical marks are not checked. Run \`map validate\` and fix the map.`;
}

/**
 * The Claude Code hook output for a file edit: `deny` blocks an edit in an off-limits area. In a critical area the
 * edit goes on, and the agent is told to record its product calls as proposals. Null lets the normal permission flow decide. Files outside a mapped repo return null.
 * A map that fails to load, or a value in it that breaks the check, never blocks an edit: the hook allows it and warns the developer and the agent (D-15).
 */
export async function hookDecision(input: HookInput): Promise<HookOutput | null> {
  const target = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  if (!target) return null;
  const file = resolve(input.cwd ?? process.cwd(), target);
  const mapDir = findMapDir(dirname(file));
  if (!mapDir) return null;
  const root = dirname(mapDir);
  const rel = relative(root, file).split(sep).join('/');
  if (rel.startsWith('../')) return null;
  const map = await loadMap(new NodeFSAdapter(), mapDir, blueprintFs(root));
  // A map that fails to load or to check never blocks an edit: the hook allows it and warns (D-15).
  const warn = (warning: string): HookOutput => ({
    systemMessage: warning,
    hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `${warning} Do not rely on AppMap control until the map loads.` },
  });
  const broken = brokenMapWarning(map);
  if (broken) return warn(broken);

  let checked: CheckResult;
  try {
    checked = checkFiles(map, [rel]);
  } catch (error) {
    const reason = (error instanceof Error ? error.message : String(error)).split('\n')[0];
    return warn(`AppMap: the control check failed (${reason}). Critical marks are not checked. Run \`map validate\` and fix the map.`);
  }
  const { verdict, files } = checked;
  if (verdict === 'go') return null;
  const areas = files[0].control.marks.map(m => m.subject).join(', ');
  if (verdict === 'refuse') {
    const reason = `AppMap: ${rel} is in an off-limits area (${areas}). Agents do not change it. Tell the developer.`;
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
  }
  // ASK does not stop the agent (spec 5b): the edit goes on, and the agent records its product calls (D-77) as proposals that the
  // person who decides answers before the merge. No ticket stops the agent (D-185-2).
  const area = `${rel} is in a critical area (${areas}). ${deciderLabel(map, 'stakeholder')} decides it.`;
  return {
    systemMessage: `AppMap: ${area} The agent continues and records its product calls there as proposals.`,
    hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `AppMap ASK: ${area} ${askSteps(map.blueprint)}` },
  };
}

function headCommit(root: string): string | undefined {
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

/**
 * True when `.map/control.yaml` differs from the default branch (origin/HEAD), committed or not, or is new.
 * False when git or the default branch is not available.
 */
function controlChanged(root: string): boolean {
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    if (git('ls-files', '--others', '--exclude-standard', '--', '.map/control.yaml')) return true;
    const base = git('merge-base', 'HEAD', git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD'));
    return git('diff', '--name-only', base, '--', '.map/control.yaml') !== '';
  } catch {
    return false;
  }
}

export async function proof(cwd: string, targets: string[], commit?: string): Promise<string> {
  const { map, root } = await load(cwd);
  return proofTemplate(map, targets, commit ?? headCommit(root), controlChanged(root), branchUsage(root));
}

/** The file the block goes in: the given one, else AGENTS.md or CLAUDE.md when one exists, else AGENTS.md. */
export function agentsFile(root: string, file?: string): string {
  if (file) return resolve(root, file);
  const found = ['AGENTS.md', 'CLAUDE.md'].find(f => existsSync(join(root, f)));
  return join(root, found ?? 'AGENTS.md');
}

/** The CLI command for the agents block: the repo's own copy when `map init` made one, else npx (D-57). */
export function defaultCli(cwd: string): string {
  const mapDir = findMapDir(cwd);
  return mapDir && existsSync(join(dirname(mapDir), LOCAL_CLI_PATH)) ? LOCAL_CLI : DEFAULT_CLI;
}

/**
 * Writes the block into the agents file and returns the paths it wrote. When the block goes in a new AGENTS.md and
 * the repo has no CLAUDE.md, it also writes a CLAUDE.md that imports AGENTS.md, so Claude Code reads the block too.
 */
export async function writeAgentsBlock(cwd: string, file?: string, cli: string = defaultCli(cwd)): Promise<string[]> {
  const { map, root } = await load(cwd);
  const path = agentsFile(root, file);
  const content = existsSync(path) ? readFileSync(path, 'utf-8') : '';
  writeFileSync(path, upsertAgentsBlock(content, agentsBlock(cli, map.blueprint)));
  const claude = join(root, 'CLAUDE.md');
  if (!file && basename(path) === 'AGENTS.md' && !existsSync(claude)) {
    writeFileSync(claude, '@AGENTS.md\n');
    return [path, claude];
  }
  return [path];
}

/** The bundled CLI: this file in the bundle, or cli/bin/map.mjs when it runs from the compiled sources. */
export function bundlePath(): string {
  const self = fileURLToPath(import.meta.url);
  return self.endsWith('.mjs') ? self : resolve(dirname(self), '../bin/map.mjs');
}

function gitRoot(cwd: string): string | undefined {
  try {
    return execFileSync('git', ['-C', cwd, 'rev-parse', '--show-toplevel'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

/**
 * Sets up AppMap in a repo, or updates its copy of the CLI. It copies the CLI into `.map/bin/`, starts
 * `.map/appmap.yaml` when there is none, and writes the agents block. Map files that exist are never changed.
 * Returns what it did, one line each.
 */
export async function init(cwd: string): Promise<string[]> {
  const mapDir = findMapDir(cwd);
  const root = mapDir ? dirname(mapDir) : (gitRoot(cwd) ?? cwd);
  const done: string[] = [];
  const config = join(root, '.map', 'appmap.yaml');
  if (!existsSync(config)) {
    mkdirSync(dirname(config), { recursive: true });
    writeFileSync(config, `schema_version: 5\nname: ${basename(root)}\npeople: []\n`);
    done.push(`Started ${relative(root, config)}`);
  }
  // The repo runs its own copy: no network and no install for each check or hook (D-57). Run init again to update it.
  const local = join(root, LOCAL_CLI_PATH);
  if (resolve(bundlePath()) !== resolve(local)) {
    mkdirSync(dirname(local), { recursive: true });
    copyFileSync(bundlePath(), local);
    chmodSync(local, 0o755);
    done.push(`Copied the CLI to ${LOCAL_CLI_PATH}. Run map commands with \`${LOCAL_CLI} <command>\``);
    // map dev reads its pages and the Next.js stand-ins from dev/ next to the CLI (D-72).
    cpSync(resolve(dirname(bundlePath()), '../dev'), join(dirname(dirname(local)), 'dev'), { recursive: true });
  }
  const [block, claude] = await writeAgentsBlock(root, undefined, LOCAL_CLI);
  done.push(`Wrote the AppMap block to ${relative(root, block)}`);
  if (claude) done.push('Wrote CLAUDE.md: it imports AGENTS.md');
  return done;
}
