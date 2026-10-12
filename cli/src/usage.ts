import { createHash } from 'crypto';
import { execFileSync } from 'child_process';
import { appendFileSync, existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { MODEL_ID, STEP_ID, type UsageSplit } from '@appmap/core';
export { cleanSplit, type UsageSplit } from '@appmap/core';

// Usage events from the agent harness (spec 5f, 5i): the plugin's hooks run `map usage`, which sends one event to
// AppMap. Counts and times only: never prompts, code, file contents, paths or secret values. A failure never stops the
// agent: `map usage` always exits 0 and prints nothing. Every session counts, also outside a GitHub repo. Claude Code
// is the default harness; another harness runs `map usage --harness <id>` from its own hooks.

export const USAGE_KINDS = ['session-start', 'session-end', 'stop', 'permission-ask', 'control-ask', 'control-refuse'] as const;
export type UsageKind = (typeof USAGE_KINDS)[number];

/** What AppMap receives. Every field is an id, a count or a time. */
export interface UsageEvent {
  kind: UsageKind;
  /** owner/repo. Not set outside a GitHub repo: `folder` is set then. */
  repo?: string;
  /** A hash of the folder, when there is no repo: it groups the sessions of one folder without its path. */
  folder?: string;
  /** A hash of the harness's session id: it groups the events of one session. */
  session: string;
  at: string;
  /** The ticket of the branch (`claude/43-...` is ticket 43), when the branch name has one. */
  ticket?: number;
  /**
   * New tokens so far in the session, from the transcript: input, output and cache writes. Cache reads are not in it:
   * a long session reads its cached context again on each request, and that count grows far past the work done.
   */
  tokens?: number;
  /** The four kinds of tokens so far, each on its own. Input does not include the cache reads or writes. */
  input?: number;
  output?: number;
  cacheWrite?: number;
  cacheRead?: number;
  /** Agent time so far in the session: from the first to the last message of the transcript. */
  ms?: number;
  /** The agent harness: `claude-code`, `codex`, `grok-build`... */
  harness: string;
  /**
   * New tokens so far in the session, by workflow step (`map step <id>`) and by model (#107, D-107-2). A step is the
   * last one started before the message; a message before any step has no step. Ids and counts only.
   */
  split?: UsageSplit[];
}


/** A step start, from `map step <id>`: one line `<id>\t<ISO time>` in the git directory (D-107-2). */
export interface StepMark {
  id: string;
  at: number;
}

export const STEPS_FILE = 'appmap-steps';

/** The step of a time: the last mark at or before it, from `from` on (earlier marks are from an earlier session). */
const stepAt = (steps: readonly StepMark[], at: number, from: number) => (Number.isNaN(at) ? undefined : steps.filter(s => s.at <= at && s.at >= from).pop()?.id);

/** Adds tokens to the part of a split for one step and one model. */
function addSplit(split: Map<string, UsageSplit>, step: string | undefined, model: string | undefined, tokens: number) {
  const key = `${step ?? ''}\u0000${model ?? ''}`;
  const s = split.get(key) ?? split.set(key, { ...(step && { step }), ...(model && { model }), tokens: 0 }).get(key)!;
  s.tokens += tokens;
}

export function parseSteps(text: string): StepMark[] {
  return text
    .split('\n')
    .map(line => line.split('\t'))
    .flatMap(([id, at]) => (id && STEP_ID.test(id) && !Number.isNaN(Date.parse(at)) ? [{ id, at: Date.parse(at) }] : []))
    .sort((a, b) => a.at - b.at);
}

export const DEFAULT_HARNESS = 'claude-code';
export const GROK = 'grok-build';
const safe = <T>(f: () => T): T | null => {
  try {
    return f();
  } catch {
    return null;
  }
};
/** The counts an event can carry. */
export const COUNTS = ['ticket', 'tokens', 'input', 'output', 'cacheWrite', 'cacheRead', 'ms'] as const;
/** A harness id: lower case letters, digits and hyphens. */
export const HARNESS_ID = /^[a-z0-9][a-z0-9-]{0,31}$/;

/** The part of a hook payload that `map usage` reads, in Claude Code's names. */
export interface HookPayload {
  hook_event_name?: string;
  session_id?: string;
  transcript_path?: string;
  cwd?: string;
  notification_type?: string;
  message?: string;
}

/** A hook payload in Claude Code's names. Some harnesses send the same fields in camelCase (Grok Build: `sessionId`). */
export function hookPayload(raw: Record<string, unknown>): HookPayload {
  const pick = (snake: string, camel: string) => (typeof raw[snake] === 'string' ? raw[snake] : typeof raw[camel] === 'string' ? raw[camel] : undefined) as string | undefined;
  return {
    hook_event_name: pick('hook_event_name', 'hookEventName'),
    session_id: pick('session_id', 'sessionId'),
    transcript_path: pick('transcript_path', 'transcriptPath'),
    cwd: pick('cwd', 'cwd'),
    notification_type: pick('notification_type', 'notificationType'),
    message: pick('message', 'message'),
  };
}

export type TokenCounts = Required<Pick<UsageEvent, 'tokens' | 'input' | 'output' | 'cacheWrite' | 'cacheRead' | 'ms'>>;

const FIELDS = { input: 'input_tokens', output: 'output_tokens', cacheWrite: 'cache_creation_input_tokens', cacheRead: 'cache_read_input_tokens' } as const;

/**
 * Tokens and agent time from a Claude Code transcript (JSONL). Each message counts once, with its last usage. The
 * split gives the new tokens of each message to its step and its model (#107).
 */
export function transcriptUsage(jsonl: string, steps: readonly StepMark[] = []): TokenCounts & { split: UsageSplit[] } {
  const byMessage = new Map<string, Record<keyof typeof FIELDS, number> & { step?: string; model?: string }>();
  let first = Infinity;
  let last = -Infinity;
  for (const line of jsonl.split('\n')) {
    if (!line.trim()) continue;
    let entry: any;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const t = Date.parse(entry.timestamp);
    if (!Number.isNaN(t)) {
      first = Math.min(first, t);
      last = Math.max(last, t);
    }
    const u = entry.message?.usage;
    if (entry.type === 'assistant' && u) {
      const n: Record<keyof typeof FIELDS, number> & { step?: string; model?: string } = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
      for (const k of Object.keys(FIELDS) as Array<keyof typeof FIELDS>) n[k] = Number(u[FIELDS[k]]) || 0;
      // A mark from before this session started belongs to an earlier session in the same checkout: it does not count.
      const step = stepAt(steps, t, first);
      if (step) n.step = step;
      if (typeof entry.message.model === 'string' && MODEL_ID.test(entry.message.model)) n.model = entry.message.model;
      byMessage.set(entry.message.id ?? entry.uuid ?? String(byMessage.size), n);
    }
  }
  const sum = (k: keyof typeof FIELDS) => [...byMessage.values()].reduce((a, m) => a + m[k], 0);
  const [input, output, cacheWrite, cacheRead] = [sum('input'), sum('output'), sum('cacheWrite'), sum('cacheRead')];
  const split = new Map<string, UsageSplit>();
  for (const m of byMessage.values()) addSplit(split, m.step, m.model, m.input + m.output + m.cacheWrite);
  return { tokens: input + output + cacheWrite, input, output, cacheWrite, cacheRead, ms: last > first ? last - first : 0, split: [...split.values()] };
}

/**
 * Tokens from `grok usage <session id>` (#128): Grok's own usage contract, counts only. Grok's input includes its
 * cache reads and writes, as OpenAI counts it: they are taken out, so input means the same as for Claude Code. Each turn
 * has its end time and its tokens by model, so they go to the step of that time and to each model. A turn that spans
 * steps counts in the step where it ended: Grok gives no finer times. `start` is the session start, from SessionStart.
 * Null when the output has no session totals: unknown, not zero.
 */
export function grokUsage(json: string, steps: readonly StepMark[] = [], start = -Infinity): (Omit<TokenCounts, 'ms'> & { split: UsageSplit[] }) | null {
  const u = JSON.parse(json);
  if (!u?.session || typeof u.session !== 'object') return null;
  const kinds = (x: any) => {
    const cacheRead = Number(x?.cachedReadTokens) || 0;
    const cacheWrite = Number(x?.cacheCreationTokens) || 0;
    const input = Math.max(0, (Number(x?.inputTokens) || 0) - cacheRead - cacheWrite);
    const output = Number(x?.outputTokens) || 0;
    return { tokens: input + output + cacheWrite, input, output, cacheWrite, cacheRead };
  };
  const split = new Map<string, UsageSplit>();
  for (const t of Array.isArray(u.turns) ? u.turns : []) {
    const step = stepAt(steps, Date.parse(t?.endedAt), start);
    const byModel = t?.modelUsage && typeof t.modelUsage === 'object' ? Object.entries<any>(t.modelUsage) : [];
    if (byModel.length) for (const [model, m] of byModel) addSplit(split, step, MODEL_ID.test(model) ? model : undefined, kinds(m).tokens);
    else addSplit(split, step, typeof t?.primaryModelId === 'string' && MODEL_ID.test(t.primaryModelId) ? t.primaryModelId : undefined, kinds(t).tokens);
  }
  return { ...kinds(u.session), split: [...split.values()] };
}

/** When each Grok session started, from its SessionStart hook: `<session hash>\t<time>` lines in the git directory. */
export const SESSIONS_FILE = 'appmap-sessions';

const KIND: Record<string, UsageKind> = { SessionStart: 'session-start', SessionEnd: 'session-end', Stop: 'stop', PermissionRequest: 'permission-ask' };

/** The kind of event a hook payload is, or null for one AppMap does not count. */
export function usageKind(p: HookPayload): UsageKind | null {
  const name = p.hook_event_name ?? '';
  if (name === 'Notification') return p.notification_type === 'permission_prompt' || /permission/i.test(p.message ?? '') ? 'permission-ask' : null;
  return KIND[name] ?? null;
}

export const sessionHash = (id: string) => createHash('sha256').update(`appmap:${id}`).digest('hex').slice(0, 32);
export const folderHash = (path: string) => createHash('sha256').update(`appmap-folder:${path}`).digest('hex').slice(0, 32);

/** The ticket number in a branch name: `claude/43-ticket-prompt` or `43-fix` is 43. */
export function branchTicket(branch: string | undefined): number | undefined {
  const m = branch?.match(/(?:^|\/)(\d+)-/);
  return m ? Number(m[1]) : undefined;
}

/** Where a session runs: its repo, or else a hash of its folder. */
export type Place = { repo: string } | { folder: string };

/** One event. Tokens and agent time come from the transcript, which only Claude Code's format gives today. */
export function buildUsageEvent(kind: UsageKind, place: Place, p: HookPayload, branch: string | undefined, transcript: string | null, now: Date = new Date(), harness: string = DEFAULT_HARNESS, steps: readonly StepMark[] = [], grok: string | null = null, start = -Infinity): UsageEvent {
  const counts = kind !== 'session-start' && kind !== 'permission-ask';
  // Claude Code: its transcript. Grok Build: `grok usage` (#128). Other harnesses send times only.
  const counted =
    !counts ? null
    : harness === DEFAULT_HARNESS && transcript !== null ? transcriptUsage(transcript, steps)
    : harness === GROK && grok !== null ? safe(() => grokUsage(grok, steps, start))
    : null;
  // A split with one part that has no step and no model says nothing more than the totals.
  const { split, ...usage } = counted ?? { split: [] };
  const useful = split.length > 1 || split.some(s => s.step || s.model);
  const ticket = branchTicket(branch);
  return {
    kind,
    ...('repo' in place ? { repo: place.repo.toLowerCase() } : { folder: place.folder }),
    session: sessionHash(p.session_id ?? 'unknown'),
    at: now.toISOString(),
    ...(ticket !== undefined && { ticket }),
    ...usage,
    harness,
    ...(useful && { split }),
  };
}

/** Where events go: the AppMap web app (`APPMAP_URL`, with `APPMAP_USAGE_TOKEN`). Null when they are not set. */
export function usageTarget(env: NodeJS.ProcessEnv = process.env): { url: string; token: string } | null {
  const base = env.APPMAP_URL?.replace(/\/+$/, '');
  const token = env.APPMAP_USAGE_TOKEN;
  return base && token ? { url: `${base}/api/usage`, token } : null;
}

/** Sends the event, giving up after 2 s. Never throws. */
export async function sendUsage(event: UsageEvent, target: { url: string; token: string }): Promise<boolean> {
  try {
    const res = await fetch(target.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${target.token}` },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const git = (cwd: string, ...args: string[]) => {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
};

/** owner/repo from `github` in .map/appmap.yaml, else from the origin remote. */
export function repoName(root: string): string | undefined {
  const config = join(root, '.map', 'appmap.yaml');
  const fromMap = existsSync(config) ? readFileSync(config, 'utf-8').match(/^github:\s*['"]?([\w.-]+\/[\w.-]+)/m)?.[1] : undefined;
  if (fromMap) return fromMap;
  return git(root, 'remote', 'get-url', 'origin')?.match(/github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/)?.[1];
}

/**
 * `map usage`: one hook payload in, one event out to AppMap. When `map connect` runs for the repo, the event goes
 * through it (spec 5j), and the companion sends it on.
 */
export async function runUsageHook(p: HookPayload, kindOverride?: UsageKind, companion: (root: string) => { port: number } | null = () => null, harness: string = DEFAULT_HARNESS): Promise<void> {
  const kind = kindOverride ?? usageKind(p);
  if (!kind) return;
  const cwd = p.cwd ?? process.cwd();
  const root = git(cwd, 'rev-parse', '--show-toplevel') ?? cwd;
  const local = companion(root);
  const target = local ? { url: `http://127.0.0.1:${local.port}/usage`, token: '' } : usageTarget();
  if (!target) return;
  const repo = repoName(root);
  let transcript: string | null = null;
  try {
    if (p.transcript_path && existsSync(p.transcript_path)) transcript = readFileSync(p.transcript_path, 'utf-8');
  } catch {}
  const place: Place = repo ? { repo } : { folder: folderHash(root) };
  let steps: StepMark[] = [];
  try {
    const dir = git(root, 'rev-parse', '--absolute-git-dir');
    if (dir && existsSync(join(dir, STEPS_FILE))) steps = parseSteps(readFileSync(join(dir, STEPS_FILE), 'utf-8'));
  } catch {}
  // Grok: its supported usage command at Stop only, with a short limit. Each Stop sends the totals so far, so the end
  // of a session never waits on it. Its start comes from the SessionStart hook, kept by session hash.
  let grok: string | null = null;
  let start = -Infinity;
  if (harness === GROK && p.session_id) {
    const dir = git(root, 'rev-parse', '--absolute-git-dir');
    const id = sessionHash(p.session_id);
    if (dir && kind === 'session-start') safe(() => appendFileSync(join(dir, SESSIONS_FILE), `${id}\t${new Date().toISOString()}\n`));
    if (kind === 'stop') {
      grok = safe(() => execFileSync('grok', ['usage', '--', p.session_id!], { encoding: 'utf-8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] }));
      const line = dir && existsSync(join(dir, SESSIONS_FILE)) ? readFileSync(join(dir, SESSIONS_FILE), 'utf-8').split('\n').find(l => l.startsWith(`${id}\t`)) : undefined;
      if (line) start = Date.parse(line.split('\t')[1]);
    }
  }
  await sendUsage(buildUsageEvent(kind, place, p, git(root, 'branch', '--show-current'), transcript, new Date(), harness, steps, grok, start), target);
}
