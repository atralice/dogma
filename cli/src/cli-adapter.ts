import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join, relative, resolve, sep } from 'path';
import {
  loadMap,
  validate as coreValidate,
  pack as corePack,
  index as coreIndex,
  checkFiles,
  deciderLabel,
  proofTemplate,
  agentsBlock,
  upsertAgentsBlock,
  DEFAULT_CLI,
  ASK_STEPS,
  alwaysAskSection,
  checkDecisionsSection,
  reduceMapDecisions,
  decisionChain,
  findDecision,
  decisionBrief,
  decisionSessionPrompt,
  assigneeFor,
  compareDecisionIds,
  personName,
  toolReadiness,
  DEFAULT_PROMPTS,
  STEP_ID
} from '@appmap/core';
import type { AppMap, CheckResult, Decision, MapIndex, Pack, ToolReadiness, ValidationResult } from '@appmap/core';
import { NodeFSAdapter } from './fs-adapter.js';
import { STEPS_FILE } from './usage.js';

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

/** A `map hook` command: `node .../map.mjs hook`, `npx -y github:atralice/appmap hook`, or `map hook`. */
const MAP_HOOK = /(map\.mjs"?|github:atralice\/appmap|(^|\s)map)\s+hook(\s|$)/;

/** True when the repo's Claude Code settings (shared or local) already run `map hook` before an edit. */
export function repoHasHook(root: string): boolean {
  return ['settings.json', 'settings.local.json'].some(name => {
    try {
      const settings = JSON.parse(readFileSync(join(root, '.claude', name), 'utf-8'));
      const groups: Array<{ hooks?: Array<{ command?: string }> }> = settings?.hooks?.PreToolUse ?? [];
      return groups.some(g => (g.hooks ?? []).some(h => typeof h.command === 'string' && MAP_HOOK.test(h.command)));
    } catch {
      return false;
    }
  });
}

/** The part of a Claude Code PreToolUse hook payload that `hookDecision` reads. */
export interface HookInput {
  tool_input?: { file_path?: string; notebook_path?: string };
  cwd?: string;
  session_id?: string;
}

/** What the hook already showed in one agent session: decision uids, and `intro` for the always-ask list and the global count. */
function shownInSession(sessionId: string | undefined): { seen: Set<string>; save: () => void } {
  if (!sessionId) return { seen: new Set(), save: () => {} };
  const file = join(tmpdir(), 'appmap-hook', `${createHash('sha256').update(sessionId).digest('hex').slice(0, 16)}.json`);
  let seen = new Set<string>();
  try {
    seen = new Set(JSON.parse(readFileSync(file, 'utf-8')));
  } catch {}
  const save = () => {
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify([...seen]));
    } catch {}
  };
  return { seen, save };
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
export async function hookDecision(input: HookInput, options: { fromPlugin?: boolean } = {}): Promise<HookOutput | null> {
  const target = input.tool_input?.file_path ?? input.tool_input?.notebook_path;
  if (!target) return null;
  const file = resolve(input.cwd ?? process.cwd(), target);
  const mapDir = findMapDir(dirname(file));
  if (!mapDir) return null;
  const root = dirname(mapDir);
  // The repo's own hook (committed in .claude/settings.json) wins: the plugin's copy then does nothing, so each edit
  // is checked once, by the CLI version that the repo pins.
  if (options.fromPlugin && repoHasHook(root)) return null;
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

  const result = checkFiles(map, [rel]);
  const { verdict, files } = result;
  // The decisions come when the agent edits code in their scope, so it needs no pack read first (D-52). Each one comes
  // once per session, and the always-ask list and the global count come at the first edit, so a long session does not
  // repeat them.
  const shown = shownInSession(input.session_id);
  const fresh = result.decisions.filter(d => !shown.seen.has(d.uid));
  const intro = input.session_id !== undefined && !shown.seen.has('intro');
  const lines = [
    ...(fresh.length || (intro && result.globalDecisions) ? checkDecisionsSection(map, fresh, intro ? result.globalDecisions : 0) : []),
    ...(intro ? alwaysAskSection(map, result.alwaysAsk) : []),
  ];
  for (const d of fresh) shown.seen.add(d.uid);
  if (intro) shown.seen.add('intro');
  shown.save();
  const rules = lines.length ? `\n${lines.join('\n')}` : '';
  if (verdict === 'go') return rules ? { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `AppMap:${rules}` } } : null;
  const areas = files[0].control.marks.map(m => m.subject).join(', ');
  if (verdict === 'refuse') {
    const reason = `AppMap: ${rel} is in an off-limits area (${areas}). Agents do not change it. Tell the developer.`;
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
  }
  // ASK does not stop the agent (spec 5b): the edit goes on, and the agent records its calls as proposals that the
  // person who decides answers before the merge. Only an important ticket stops, and the ticket prompt says so.
  const area = `${rel} is in a critical area (${areas}). ${deciderLabel(map, 'stakeholder')} decides it.`;
  return {
    systemMessage: `AppMap: ${area} The agent continues and records its calls there as proposals.`,
    hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `AppMap ASK: ${area} ${ASK_STEPS}${rules}` },
  };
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

/**
 * The prompt templates (D-145-5): each name, and whether the repo has its own file or uses AppMap's default. With
 * `write`, copies each default the repo does not have into .map/prompts/, so the repo owns it. It never overwrites.
 */
export async function prompts(cwd: string, write: boolean): Promise<Array<{ name: string; own: boolean; written: boolean }>> {
  const { map, root } = await load(cwd);
  const dir = join(root, '.map', 'prompts');
  return Object.entries(DEFAULT_PROMPTS).map(([name, text]) => {
    const own = map.prompts?.[name] !== undefined;
    if (!write || own) return { name, own, written: false };
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${name}.md`), text);
    return { name, own: true, written: true };
  });
}

/**
 * `map step <id>` (#107, D-107-2): marks the start of a workflow step for the usage of this checkout. It appends
 * `<id>\t<time>` to a file in the git directory, which `map usage` reads. Returns the step and its model.
 */
export async function startStep(cwd: string, id: string, now: Date = new Date()): Promise<{ id: string; model?: string }> {
  const { map, root } = await load(cwd);
  if (!STEP_ID.test(id)) throw new Error(`"${id}" is not a step id: use a short id in lower case, such as plan.`);
  const steps = Array.isArray(map.workflow?.steps) ? map.workflow.steps : [];
  const step = steps.find(s => s.id === id);
  if (steps.length && !step) throw new Error(`.map/workflow.yaml has no step "${id}". Its steps: ${steps.map(s => s.id).join(', ')}.`);
  const dir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: root, encoding: 'utf-8' }).trim();
  // The file keeps the last 200 marks: usage reads only the marks of the session that runs.
  const file = join(dir, STEPS_FILE);
  const kept = existsSync(file) ? readFileSync(file, 'utf-8').split('\n').filter(Boolean).slice(-199) : [];
  writeFileSync(file, [...kept, `${id}\t${now.toISOString()}`, ''].join('\n'));
  return { id, ...(step?.model && { model: step.model }) };
}

/** Current decisions, or the chain of one decision. */
export async function decisions(cwd: string, id: string | null): Promise<{ map: AppMap; current: Decision[]; chain?: Decision[] }> {
  const { map } = await load(cwd);
  const log = reduceMapDecisions(map);
  if (!id) return { map, current: log.current };
  const found = findDecision(log, id);
  if (!found) throw new Error(`Not found: decision ${id}. Run \`map decisions\` to list them.`);
  return { map, current: log.current, chain: decisionChain(log, found.uid) };
}

function commandExists(name: string): boolean {
  try {
    execFileSync(process.platform === 'win32' ? 'where' : 'which', [name], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Which catalog tools are ready here: granted, commands on the PATH, env vars set (presence only). */
export async function doctor(cwd: string): Promise<ToolReadiness[]> {
  const { map } = await load(cwd);
  return toolReadiness(map, name => Boolean(process.env[name]), commandExists);
}

/** A decision-session prompt for the open questions, optionally only those waiting for one person. */
export async function decisionPrompt(cwd: string, forPerson?: string): Promise<string> {
  const { map } = await load(cwd);
  const open = reduceMapDecisions(map).current.filter(d => !d.answer && (!forPerson || assigneeFor(map, d) === forPerson));
  if (open.length === 0) return forPerson ? `No open questions wait for ${forPerson}.` : 'No open questions.';
  const name = (id?: string) => personName(map, id);
  const briefs = open.sort((a, b) => compareDecisionIds(a.id, b.id)).map(d => decisionBrief(d, name));
  const person = forPerson ? { id: forPerson, name: name(forPerson) } : { name: 'the developer' };
  return decisionSessionPrompt(map.config.github ?? map.config.name, briefs, person, new Date().toISOString().slice(0, 10));
}
