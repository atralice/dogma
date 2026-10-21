import { execFileSync } from 'child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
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
  ASK_STEPS
} from '@appmap/core';
import type { AppMap, CheckResult, ValidationResult } from '@appmap/core';
import { NodeFSAdapter } from './fs-adapter.js';

const NOT_FOUND = `.map/ directory not found (searched up from current directory). To start one, run \`${DEFAULT_CLI} init\``;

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
  return coreValidate(map, { files: listFiles(root) });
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

/**
 * The Claude Code hook output for a file edit: `deny` blocks an edit in an off-limits area. In a critical area the
 * edit goes on, and the agent is told to record its calls as proposals. Null lets the normal permission flow decide. Files outside a mapped repo return null.
 * A map that fails to load never blocks an edit: the hook allows it and warns the developer and the agent (D-15).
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
  const map = await loadMap(new NodeFSAdapter(), mapDir);
  const fatal = map.errors.filter(e => e.fatal);
  if (fatal.length > 0) {
    const more = fatal.length > 1 ? `, +${fatal.length - 1} more` : '';
    const errors = `${fatal[0].file}: ${fatal[0].error.split('\n')[0]}${more}`;
    const warning = `AppMap: the map does not load (${errors}). Critical marks are not checked. Run \`map validate\` and fix the map.`;
    return {
      systemMessage: warning,
      hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `${warning} Do not rely on AppMap control until the map loads.` },
    };
  }

  const { verdict, files } = checkFiles(map, [rel]);
  if (verdict === 'go') return null;
  const areas = files[0].control.marks.map(m => m.subject).join(', ');
  if (verdict === 'refuse') {
    const reason = `AppMap: ${rel} is in an off-limits area (${areas}). Agents do not change it. Tell the developer.`;
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
  }
  // ASK does not stop the agent (spec 5b): the edit goes on, and the agent records its calls as proposals that the
  // person who decides answers before the merge. No ticket stops the agent (D-185-2).
  const area = `${rel} is in a critical area (${areas}). ${deciderLabel(map, 'stakeholder')} decides it.`;
  return {
    systemMessage: `AppMap: ${area} The agent continues and records its calls there as proposals.`,
    hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `AppMap ASK: ${area} ${ASK_STEPS}` },
  };
}

/** Runs git in `dir` and returns its trimmed output. Throws when git fails. */
function git(dir: string, ...args: string[]): string {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function headCommit(root: string): string | undefined {
  try {
    return git(root, 'rev-parse', '--short', 'HEAD');
  } catch {
    return undefined;
  }
}

/**
 * True when `.map/control.yaml` differs from the default branch (origin/HEAD), committed or not, or is new.
 * False when git or the default branch is not available.
 */
function controlChanged(root: string): boolean {
  try {
    if (git(root, 'ls-files', '--others', '--exclude-standard', '--', '.map/control.yaml')) return true;
    const base = git(root, 'merge-base', 'HEAD', git(root, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD'));
    return git(root, 'diff', '--name-only', base, '--', '.map/control.yaml') !== '';
  } catch {
    return false;
  }
}

/**
 * True when the proof would name the commit before some of the work: a tracked file has changes that are not
 * committed, or a map file is not tracked yet. Other untracked files do not count. False outside git.
 */
export function uncommitted(cwd: string): boolean {
  const mapDir = findMapDir(cwd);
  if (!mapDir) return false;
  const root = dirname(mapDir);
  try {
    if (git(root, 'ls-files', '--others', '--exclude-standard', '--', '.map')) return true;
  } catch {
    return false;
  }
  try {
    git(root, 'diff', '--quiet', 'HEAD');
    return false;
  } catch {
    return true;
  }
}

export async function proof(cwd: string, targets: string[], commit?: string): Promise<string> {
  const { map, root } = await load(cwd);
  return proofTemplate(map, targets, commit ?? headCommit(root), controlChanged(root));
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
  const { root } = await load(cwd);
  const path = agentsFile(root, file);
  const content = existsSync(path) ? readFileSync(path, 'utf-8') : '';
  writeFileSync(path, upsertAgentsBlock(content, agentsBlock(cli)));
  const claude = join(root, 'CLAUDE.md');
  if (!file && basename(path) === 'AGENTS.md' && !existsSync(claude)) {
    writeFileSync(claude, '@AGENTS.md\n');
    return [path, claude];
  }
  return [path];
}

/** The bundled CLI: this file in the bundle, or cli/bin/map.mjs when it runs from the compiled sources. */
function bundlePath(): string {
  const self = fileURLToPath(import.meta.url);
  return self.endsWith('.mjs') ? self : resolve(dirname(self), '../bin/map.mjs');
}

function gitRoot(cwd: string): string | undefined {
  try {
    return git(cwd, 'rev-parse', '--show-toplevel');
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
  }
  const [block, claude] = await writeAgentsBlock(root, undefined, LOCAL_CLI);
  done.push(`Wrote the AppMap block to ${relative(root, block)}`);
  if (claude) done.push('Wrote CLAUDE.md: it imports AGENTS.md');
  return done;
}
