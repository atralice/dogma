import { execFileSync } from 'child_process';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { homedir } from 'os';
import { dirname, join } from 'path';
import type { UsageRow } from '@appmap/core';

// The usage table of the proof, from the Claude Code transcripts on this machine (D-64). Counts and times only: it
// never copies a prompt, code or a path. With no transcript for the branch (another harness), the table stays a
// template for the agent to fill in.

/** A transcript line, in Claude Code's names: only the fields that usage reads. */
interface Entry {
  type?: string;
  timestamp?: string;
  gitBranch?: string;
  isMeta?: boolean;
  isSidechain?: boolean;
  origin?: { kind?: string };
  permissionDecision?: { source?: string };
  message?: {
    id?: string;
    content?: unknown;
    usage?: Record<string, number>;
  };
}

const parse = (jsonl: string): Entry[] =>
  jsonl.split('\n').flatMap(line => {
    try {
      return line.trim() ? [JSON.parse(line) as Entry] : [];
    } catch {
      return [];
    }
  });

const blocks = (e: Entry): Array<Record<string, unknown>> => (Array.isArray(e.message?.content) ? e.message.content : []);

/** A prompt that a person typed. Older transcripts have no `origin`: then each user message that is not a tool result. */
const isHumanPrompt = (e: Entry) =>
  e.type === 'user' && !e.isMeta && (e.origin ? e.origin.kind === 'human' : !blocks(e).some(b => b.type === 'tool_result'));

export const minutes = (ms: number) => {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
};
const minute = (ms: number) => new Date(ms).toISOString().slice(0, 16) + 'Z';

/**
 * One session's row, from its transcript and its subagents' transcripts. Only the entries on `branch` count.
 * - Tokens: input, output and cache writes of each message once. Cache reads are not in it: a long session reads its
 *   cached context again on each request, and that count grows far past the work done.
 * - Agent time: from each prompt of the person to the last entry before the next prompt, added up. The time that the
 *   session waits for the person is not in it.
 * - Step-ins: the prompts after the one that started the session, the questions that the agent asked, and the permissions that the person gave
 *   or refused.
 * `seen`: message ids that an earlier session counted (a resumed session repeats them).
 */
export function sessionUsage(jsonl: string, branch: string, subagents: readonly string[] = [], seen = new Set<string>()): (UsageRow & { at: number }) | null {
  const onBranch = (e: Entry) => e.gitBranch === branch && (e.type === 'user' || e.type === 'assistant');
  const main = parse(jsonl).filter(onBranch);
  const times = main.map(e => Date.parse(e.timestamp ?? '')).filter(t => !Number.isNaN(t));
  if (!times.length) return null;

  const tokens = new Map<string, number>();
  for (const e of [...main, ...subagents.flatMap(s => parse(s).filter(onBranch))]) {
    const u = e.message?.usage;
    if (e.type !== 'assistant' || !u || !e.message?.id || seen.has(e.message.id)) continue;
    tokens.set(e.message.id, (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_creation_input_tokens || 0));
  }
  for (const id of tokens.keys()) seen.add(id);

  // A session that came to the branch after its first prompt starts a turn at its first entry on the branch.
  let agentMs = 0;
  let turn: [number, number] | null = isHumanPrompt(main[0]) ? null : [times[0], times[0]];
  let prompts = 0;
  const questions = new Set<string>();
  const asked = new Set<string>();
  for (const e of main) {
    const t = Date.parse(e.timestamp ?? '');
    if (isHumanPrompt(e)) {
      prompts++;
      if (turn) agentMs += turn[1] - turn[0];
      turn = Number.isNaN(t) ? null : [t, t];
    } else if (turn && !Number.isNaN(t)) turn[1] = t;
    for (const b of blocks(e)) {
      if (b.type === 'tool_use' && b.name === 'AskUserQuestion') questions.add(String(b.id));
      if (b.type === 'tool_result' && e.permissionDecision?.source?.startsWith('user')) asked.add(String(b.tool_use_id));
    }
  }
  if (turn) agentMs += turn[1] - turn[0];
  const stepIns = prompts - (isHumanPrompt(main[0]) ? 1 : 0) + new Set([...questions, ...asked]).size;

  const at = Math.min(...times);
  return {
    at,
    start: minute(at),
    end: minute(Math.max(...times)),
    tokens: [...tokens.values()].reduce((a, n) => a + n, 0),
    agentTime: minutes(agentMs),
    stepIns,
  };
}

/** Claude Code keeps the transcripts of a folder in `projects/<the path, each other character a hyphen>`. */
const slug = (path: string) => path.replace(/[^a-zA-Z0-9]/g, '-');

/** The usage rows of the current branch, oldest session first. None when git or the transcripts are not there. */
export function branchUsage(root: string): UsageRow[] {
  try {
    const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
    // A pull request comes from a branch: the default branch would add up every session that ran on it.
    const base = (() => {
      try {
        return git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD').replace(/^origin\//, '');
      } catch {
        return null;
      }
    })();
    if (branch === 'HEAD' || branch === base) return [];
    const projects = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
    if (!existsSync(projects)) return [];
    // The main checkout and its worktrees: the ones that git lists, and the removed ones under the main checkout.
    const main = slug(dirname(git('rev-parse', '--path-format=absolute', '--git-common-dir')));
    const worktrees = new Set(git('worktree', 'list', '--porcelain').split('\n').flatMap(l => (l.startsWith('worktree ') ? [slug(l.slice(9))] : [])));
    const dirs = readdirSync(projects).filter(d => d === main || d.startsWith(`${main}-`) || worktrees.has(d));

    const needle = `"gitBranch":"${branch}"`;
    const sessions: Array<{ text: string; subagents: string[]; at: number }> = [];
    for (const dir of dirs.map(d => join(projects, d))) {
      for (const file of readdirSync(dir).filter(f => f.endsWith('.jsonl'))) {
        const text = readFileSync(join(dir, file), 'utf-8');
        if (!text.includes(needle)) continue;
        const subDir = join(dir, file.slice(0, -'.jsonl'.length), 'subagents');
        const subagents = existsSync(subDir) ? readdirSync(subDir).filter(f => f.endsWith('.jsonl')).map(f => readFileSync(join(subDir, f), 'utf-8')) : [];
        const at = sessionUsage(text, branch)?.at;
        if (at !== undefined) sessions.push({ text, subagents, at });
      }
    }
    // Oldest first, so a message that a resumed session repeats counts in the session that made it.
    const seen = new Set<string>();
    return sessions
      .sort((a, b) => a.at - b.at)
      .map(s => {
        const { at: _, ...row } = sessionUsage(s.text, branch, s.subagents, seen)!;
        return row;
      });
  } catch {
    return [];
  }
}
