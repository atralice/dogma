import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execFileSync } from 'child_process';
import { usageTemplate } from '@appmap/core';
import { branchUsage, minutes, sessionUsage } from '../usage.js';

const B = 'claude/7-thing';
const at = (min: number) => new Date(Date.UTC(2026, 9, 23, 10, min)).toISOString();
const prompt = (min: number, branch = B) => ({ type: 'user', timestamp: at(min), gitBranch: branch, origin: { kind: 'human' }, message: { content: 'secret prompt' } });
const reply = (min: number, id: string, usage = { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 9000 }, content: unknown[] = [], branch = B) => ({
  type: 'assistant',
  timestamp: at(min),
  gitBranch: branch,
  message: { id, usage, content },
});
const result = (min: number, toolId: string, source = 'config') => ({
  type: 'user',
  timestamp: at(min),
  gitBranch: B,
  permissionDecision: { decision: 'accept', source },
  message: { content: [{ type: 'tool_result', tool_use_id: toolId }] },
});
const jsonl = (...entries: object[]) => entries.map(e => JSON.stringify(e)).join('\n') + '\nnot json\n';

test('usage - tokens leave out cache reads, and each message counts once', () => {
  const row = sessionUsage(jsonl(prompt(0), reply(1, 'm1'), reply(2, 'm1'), reply(3, 'm2')), B)!;
  assert.equal(row.tokens, 230);
  const sub = jsonl(reply(1, 's1'));
  assert.equal(sessionUsage(jsonl(prompt(0), reply(1, 'm1')), B, [sub])!.tokens, 230, 'subagent tokens count');
});

test('usage - agent time adds up the turns, not the wait for the person', () => {
  const row = sessionUsage(jsonl(prompt(0), reply(5, 'a'), prompt(60), reply(62, 'b'), result(70, 't1')), B)!;
  assert.equal(row.start, '2026-10-23T10:00Z');
  assert.equal(row.end, '2026-10-23T11:10Z');
  assert.equal(row.agentTime, '15m');
  assert.equal(minutes(65 * 60000), '1h 5m');
});

test('usage - step-ins: later prompts, questions, and permissions that the person gave', () => {
  const ask = [{ type: 'tool_use', id: 'q1', name: 'AskUserQuestion' }];
  const row = sessionUsage(
    jsonl(prompt(0), reply(1, 'a', undefined, ask), result(2, 'q1', 'user_temporary'), result(3, 't2', 'user_temporary'), result(4, 't3'), prompt(5)),
    B
  )!;
  assert.equal(row.stepIns, 3, 'the question once, one permission, one later prompt; a permission from config is not one');
});

test('usage - a turn belongs to the branch of its last entry, so work before the branch was made counts (D-70)', () => {
  const row = sessionUsage(
    jsonl(prompt(0, 'main'), reply(1, 'x', undefined, [], 'main'), reply(3, 'a', undefined, [], 'old'), reply(6, 'b'), prompt(10, 'old'), reply(12, 'c', undefined, [], 'other')),
    B
  )!;
  assert.equal(row.start, '2026-10-23T10:00Z');
  assert.equal(row.end, '2026-10-23T10:06Z');
  assert.equal(row.tokens, 345);
  assert.equal(row.agentTime, '6m');
  assert.equal(row.stepIns, 0, 'the prompt that began the work on the branch is not a step-in');
  assert.equal(sessionUsage(jsonl(prompt(0, 'main')), B), null);
});

test('usage - two turns of one session go to two branches, and the base branch owns no turn', () => {
  const log = jsonl(prompt(0, 'a'), reply(5, 'a1', undefined, [], 'a'), prompt(10, 'a'), reply(15, 'b1', undefined, [], 'b'), reply(16, 'b2', undefined, [], 'main'));
  assert.deepEqual([sessionUsage(log, 'a')!.agentTime, sessionUsage(log, 'a')!.tokens], ['5m', 115]);
  assert.deepEqual([sessionUsage(log, 'b', [], new Set(), 'main')!.agentTime, sessionUsage(log, 'b', [], new Set(), 'main')!.tokens], ['6m', 230]);
  assert.equal(sessionUsage(log, 'main', [], new Set(), 'main'), null);
});

test('usage - a wait of more than 30 minutes is not agent time, and subagents count in the turns of the branch only', () => {
  const log = jsonl(prompt(0), reply(5, 'a'), reply(125, 'b'), reply(130, 'c'), prompt(600, 'main'), reply(601, 'd', undefined, [], 'main'));
  const row = sessionUsage(log, B, [jsonl(reply(2, 's1'), reply(300, 's2'))], new Set(), 'main')!;
  assert.equal(row.agentTime, '10m');
  assert.equal(row.tokens, 115 * 4, 'a, b, c and s1; s2 ran between the turns');
});

test('usage - the rows of the branch come from the transcripts of the checkout, oldest first, with no prompt text', () => {
  const root = mkdtempSync(join(tmpdir(), 'appmap-usage-'));
  const repo = join(root, 'repo');
  mkdirSync(repo);
  const git = (...args: string[]) => execFileSync('git', ['-C', repo, ...args], { stdio: 'ignore' });
  git('init', '-q', '-b', B);
  git('-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-q', '--allow-empty', '-m', 'x');
  const config = join(root, 'claude');
  const dir = join(config, 'projects', execFileSync('git', ['-C', repo, 'rev-parse', '--show-toplevel'], { encoding: 'utf-8' }).trim().replace(/[^a-zA-Z0-9]/g, '-'));
  mkdirSync(join(dir, 's2', 'subagents'), { recursive: true });
  writeFileSync(join(dir, 's2.jsonl'), jsonl(prompt(30), reply(31, 'b')));
  writeFileSync(join(dir, 's2', 'subagents', 'agent-1.jsonl'), jsonl(reply(31, 'c')));
  writeFileSync(join(dir, 's1.jsonl'), jsonl(prompt(0), reply(1, 'a')));
  writeFileSync(join(dir, 'other.jsonl'), jsonl(prompt(0, 'main'), reply(1, 'z', undefined, [], 'main')));

  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = config;
  try {
    const rows = branchUsage(repo);
    assert.deepEqual(rows.map(r => [r.start, r.tokens]), [['2026-10-23T10:00Z', 115], ['2026-10-23T10:30Z', 230]]);
    const table = usageTemplate(rows);
    assert.ok(table.includes('| 2 | 2026-10-23T10:30Z | 2026-10-23T10:31Z | 230 | 1m | 0 |'));
    assert.ok(!table.includes('secret prompt') && !table.includes('<YYYY'));
    assert.match(table, /<!-- Paste this table as it is\./);
    git('update-ref', `refs/remotes/origin/${B}`, 'HEAD');
    git('symbolic-ref', 'refs/remotes/origin/HEAD', `refs/remotes/origin/${B}`);
    assert.deepEqual(branchUsage(repo), [], 'the default branch has no rows');
    git('symbolic-ref', '--delete', 'refs/remotes/origin/HEAD');
    git('checkout', '-q', '--detach');
    assert.deepEqual(branchUsage(repo), [], 'no branch, no rows');
  } finally {
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before;
  }
});

test('usage - with no rows, the table is a template for the agent', () => {
  assert.ok(usageTemplate([]).includes('| 1 | <YYYY-MM-DDTHH:MMZ> |'));
  assert.doesNotMatch(usageTemplate([]), /Paste this table/);
});
