import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createServer } from 'http';
import type { AddressInfo } from 'net';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { spawn, execFileSync } from 'child_process';
import { branchTicket, buildUsageEvent, cleanSplit, folderHash, grokUsage, parseSteps, sendUsage, sessionHash, transcriptUsage, usageKind, usageTarget } from '../usage.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliPath = join(__dirname, '..', '..', 'dist', 'index.js');

const TRANSCRIPT = [
  { type: 'user', timestamp: '2026-10-05T19:00:00Z', message: { role: 'user', content: 'a secret prompt' } },
  { type: 'assistant', timestamp: '2026-10-05T19:00:05Z', message: { id: 'm1', usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 0 } } },
  // The same message again (one line for each content block): it counts once.
  { type: 'assistant', timestamp: '2026-10-05T19:00:06Z', message: { id: 'm1', usage: { input_tokens: 10, output_tokens: 7, cache_read_input_tokens: 100, cache_creation_input_tokens: 0 } } },
  { type: 'assistant', timestamp: '2026-10-05T19:10:00Z', message: { id: 'm2', usage: { input_tokens: 1, output_tokens: 2, cache_creation_input_tokens: 4 } } },
].map(l => JSON.stringify(l)).join('\n') + '\nnot json\n';

test('usage - tokens and agent time from the transcript; each message counts once', () => {
  // Cache reads are counted on their own, never in tokens: a long session reads its context again on every request.
  assert.deepEqual(transcriptUsage(TRANSCRIPT), { tokens: 11 + 9 + 4, input: 11, output: 9, cacheWrite: 4, cacheRead: 100, ms: 10 * 60_000, split: [{ tokens: 24 }] });
  assert.deepEqual(transcriptUsage(''), { tokens: 0, input: 0, output: 0, cacheWrite: 0, cacheRead: 0, ms: 0, split: [] });
});

test('usage - hook payloads map to event kinds; other hooks send nothing', () => {
  assert.equal(usageKind({ hook_event_name: 'SessionStart' }), 'session-start');
  assert.equal(usageKind({ hook_event_name: 'SessionEnd' }), 'session-end');
  assert.equal(usageKind({ hook_event_name: 'Stop' }), 'stop');
  assert.equal(usageKind({ hook_event_name: 'PermissionRequest' }), 'permission-ask');
  assert.equal(usageKind({ hook_event_name: 'Notification', notification_type: 'permission_prompt' }), 'permission-ask');
  assert.equal(usageKind({ hook_event_name: 'Notification', message: 'Claude is waiting for your input' }), null);
  assert.equal(usageKind({ hook_event_name: 'UserPromptSubmit' }), null);
  assert.equal(branchTicket('claude/86-usage-events'), 86);
  assert.equal(branchTicket('main'), undefined);
});

test('usage - an event has ids, counts and times only: never the prompt, a path or the session id itself', () => {
  const e = buildUsageEvent('session-end', { repo: 'Atralice/AppMap' }, { session_id: 'abc-123', transcript_path: '/home/me/t.jsonl', cwd: '/home/me/repo' }, 'claude/86-usage', TRANSCRIPT, new Date('2026-10-05T19:11:00Z'));
  assert.deepEqual(e, { kind: 'session-end', repo: 'atralice/appmap', session: sessionHash('abc-123'), at: '2026-10-05T19:11:00.000Z', ticket: 86, tokens: 24, input: 11, output: 9, cacheWrite: 4, cacheRead: 100, ms: 600_000, harness: 'claude-code' });
  const text = JSON.stringify(e);
  for (const leak of ['secret', '/home', 'abc-123']) assert.ok(!text.includes(leak), leak);
  assert.equal(usageTarget({}), null);
  assert.deepEqual(usageTarget({ APPMAP_URL: 'https://x.app/', APPMAP_USAGE_TOKEN: 't' }), { url: 'https://x.app/api/usage', token: 't' });
});

/** A fake AppMap that records what it receives. */
async function fakeAppMap() {
  const got: Array<{ auth?: string; body: any }> = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => {
      got.push({ auth: req.headers.authorization, body: JSON.parse(body) });
      res.writeHead(200).end('{}');
    });
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  return { got, server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

test('usage - sendUsage posts with the token; an AppMap that is down never fails the hook', async () => {
  const app = await fakeAppMap();
  const e = buildUsageEvent('stop', { repo: 'a/b' }, { session_id: 's' }, undefined, null);
  assert.equal(await sendUsage(e, { url: `${app.url}/api/usage`, token: 'tok' }), true);
  assert.equal(app.got[0].auth, 'Bearer tok');
  app.server.close();
  assert.equal(await sendUsage(e, { url: 'http://127.0.0.1:9/api/usage', token: 'tok' }), false);
});

function runCli(args: string[], cwd: string, input: string, env: Record<string, string>): Promise<{ code: number | null; stdout: string }> {
  return new Promise(done => {
    const child = spawn('node', [cliPath, ...args], { cwd, env: { ...process.env, ...env } });
    let stdout = '';
    child.stdout.on('data', c => (stdout += c));
    child.on('close', code => done({ code, stdout }));
    child.stdin.end(input);
  });
}

test('usage - map usage and the control hook send events; map usage always exits 0 with no output', async () => {
  const app = await fakeAppMap();
  const root = mkdtempSync(join(tmpdir(), 'appmap-usage-'));
  const files: Record<string, string> = {
    '.map/appmap.yaml': 'schema_version: 5\nname: bloc\ngithub: atralice/gb\npeople:\n  - { id: antonio, name: Antonio }\n  - { id: agos, name: Agos }\n',
    '.map/control.yaml': 'developer: antonio\nstakeholder: agos\ncritical:\n  - { subject: module:billing, decides: stakeholder, by: agos, at: 2026-10-01 }\n',
    '.map/modules/billing.yaml': 'id: billing\ntitle: Billing\npaths: [src/billing/**]\n',
    'src/billing/charge.ts': '',
  };
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), c);
  }
  execFileSync('git', ['init', '-q', '-b', 'claude/12-refunds'], { cwd: root });
  const env = { APPMAP_URL: app.url, APPMAP_USAGE_TOKEN: 'tok' };
  const start = await runCli(['usage'], root, JSON.stringify({ hook_event_name: 'SessionStart', session_id: 's1', cwd: root }), env);
  assert.deepEqual([start.code, start.stdout], [0, '']);
  const hook = await runCli(['hook'], root, JSON.stringify({ tool_input: { file_path: join(root, 'src/billing/charge.ts') }, cwd: root, session_id: 's1' }), env);
  assert.match(hook.stdout, /AppMap ASK/);
  const broken = await runCli(['usage'], root, 'not json', env);
  assert.deepEqual([broken.code, broken.stdout], [0, '']);
  app.server.close();
  assert.deepEqual(app.got.map(g => [g.body.kind, g.body.repo, g.body.ticket, g.body.session]), [
    ['session-start', 'atralice/gb', 12, sessionHash('s1')],
    ['control-ask', 'atralice/gb', 12, sessionHash('s1')],
  ]);
});

test('usage - every session counts: a folder with no repo sends a hash of its folder; another harness names itself', async () => {
  const app = await fakeAppMap();
  const root = mkdtempSync(join(tmpdir(), 'appmap-norepo-'));
  const env = { APPMAP_URL: app.url, APPMAP_USAGE_TOKEN: 'tok' };
  // Grok Build sends Claude Code's fields in camelCase.
  const sent = await runCli(['usage', '--harness', 'grok-build'], root, JSON.stringify({ hookEventName: 'SessionStart', sessionId: 'g1', cwd: root }), env);
  assert.deepEqual([sent.code, sent.stdout], [0, '']);
  // A harness id that is not an id sends nothing.
  await runCli(['usage', '--harness', 'Bad Id!'], root, JSON.stringify({ hook_event_name: 'SessionStart', session_id: 'g2', cwd: root }), env);
  app.server.close();
  assert.equal(app.got.length, 1);
  const { at, ...body } = app.got[0].body;
  assert.deepEqual(body, { kind: 'session-start', folder: folderHash(root), session: sessionHash('g1'), harness: 'grok-build' });
  assert.ok(!JSON.stringify(app.got[0].body).includes(root));
});

test('usage - tokens by workflow step and model: map step marks, message models, ids and counts only (#107)', () => {
  const lines = [
    { type: 'assistant', timestamp: '2026-10-05T19:00:05Z', message: { id: 'a', model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 5 } } },
    { type: 'assistant', timestamp: '2026-10-05T19:05:00Z', message: { id: 'b', model: 'claude-opus-5-5', usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: 'assistant', timestamp: '2026-10-05T19:20:00Z', message: { id: 'c', model: 'claude-sonnet-5-5', usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 10 } } },
  ].map(l => JSON.stringify(l)).join('\n');
  // "after" was marked by an earlier session in the same checkout: it does not count in this one.
  const steps = parseSteps('after\t2026-10-05T18:00:00Z\nplan\t2026-10-05T19:01:00Z\nbuild\t2026-10-05T19:10:00Z\nBad Step\tx\n');
  assert.deepEqual(steps.map(s => s.id), ['after', 'plan', 'build']);
  // The first message is before any step; the second is in plan; the third in build, on another model.
  assert.deepEqual(transcriptUsage(lines, steps).split, [{ model: 'claude-opus-5-5', tokens: 15 }, { step: 'plan', model: 'claude-opus-5-5', tokens: 2 }, { step: 'build', model: 'claude-sonnet-5-5', tokens: 160 }]);
  const e = buildUsageEvent('stop', { repo: 'a/b' }, { session_id: 's' }, undefined, lines, new Date('2026-10-05T19:21:00Z'), 'claude-code', steps);
  assert.equal(e.split?.length, 3);
  // A split with nothing but the total is left out.
  assert.equal(buildUsageEvent('stop', { repo: 'a/b' }, { session_id: 's' }, undefined, TRANSCRIPT).split, undefined);
  assert.deepEqual(cleanSplit([{ step: 'plan', model: 'x', tokens: 3 }]), [{ step: 'plan', model: 'x', tokens: 3 }]);
  assert.equal(cleanSplit([{ step: 'Bad Step', tokens: 3 }]), undefined, 'a step that is not an id is refused');
});

test('usage - Grok Build: tokens from grok usage, without its cache in input; split by turn step and model (#128)', () => {
  const json = JSON.stringify({
    sessionId: 'g1',
    session: { inputTokens: 1000, outputTokens: 50, cachedReadTokens: 800, cacheCreationTokens: 100, reasoningTokens: 7, totalTokens: 1050, primaryModelId: 'grok-4.7-build' },
    turns: [
      { endedAt: '2026-10-12T10:00:00Z', inputTokens: 400, outputTokens: 20, cachedReadTokens: 300, cacheCreationTokens: 50, primaryModelId: 'grok-4.7-build' },
      { endedAt: '2026-10-12T10:30:00Z', inputTokens: 600, outputTokens: 30, cachedReadTokens: 500, cacheCreationTokens: 50, primaryModelId: 'grok-4.7-build' },
    ],
  });
  // "after" is from an earlier session; plan started before the first turn ended; build before the second.
  const steps = parseSteps('after\t2026-10-12T08:00:00Z\nplan\t2026-10-12T09:59:00Z\nbuild\t2026-10-12T10:10:00Z\n');
  // Input 1000 holds 800 cache reads and 100 cache writes: 100 is new input.
  assert.deepEqual(grokUsage(json, steps), {
    tokens: 250, input: 100, output: 50, cacheWrite: 100, cacheRead: 800,
    split: [{ step: 'plan', model: 'grok-4.7-build', tokens: 50 + 20 + 50 }, { step: 'build', model: 'grok-4.7-build', tokens: 50 + 30 + 50 }],
  });
  const e = buildUsageEvent('stop', { repo: 'a/b' }, { session_id: 'g1' }, undefined, null, new Date('2026-10-12T10:31:00Z'), 'grok-build', steps, json);
  assert.deepEqual([e.tokens, e.input, e.output, e.cacheWrite, e.cacheRead, e.harness], [250, 100, 50, 100, 800, 'grok-build']);
  // Tokens by model, when the turn has them; output with no session totals is unknown, not zero.
  const two = JSON.stringify({ session: { inputTokens: 10, outputTokens: 1 }, turns: [{ endedAt: '2026-10-12T10:00:00Z', modelUsage: { 'grok-4.7-build': { inputTokens: 6, outputTokens: 1 }, 'grok-mini': { inputTokens: 4 } } }] });
  assert.deepEqual(grokUsage(two)?.split, [{ model: 'grok-4.7-build', tokens: 7 }, { model: 'grok-mini', tokens: 4 }]);
  assert.equal(grokUsage('{}'), null);
  // A mark from before the session started (SessionStart) does not count.
  assert.deepEqual(grokUsage(two, parseSteps('plan\t2026-10-12T09:00:00Z\n'), Date.parse('2026-10-12T09:30:00Z'))?.split.map((x) => x.step), [undefined, undefined]);
  // Not JSON (grok missing, or a timeout): no counts, never an error.
  assert.equal(buildUsageEvent('stop', { repo: 'a/b' }, { session_id: 'g1' }, undefined, null, new Date(), 'grok-build', [], 'no').tokens, undefined);
});
