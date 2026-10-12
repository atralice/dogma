import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createServer, request } from 'http';
import type { AddressInfo } from 'net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { execFileSync } from 'child_process';
import type { Requirement } from '@appmap/core';
import { envFileNames, firstVersion, machineId, runChecks, versionOk } from '../local-checks.js';
import { runningCompanion, startCompanion } from '../connect.js';
import { runUsageHook } from '../usage.js';

const SECRET = 'sk_live_must_not_leave';

test('checks - a .env file gives names only', () => {
  const names = envFileNames(`# comment\nexport DATABASE_URL=postgres://u:${SECRET}@h/db\nNEXTAUTH_SECRET = ${SECRET}\nnot a line\n`);
  assert.deepEqual([...names], ['DATABASE_URL', 'NEXTAUTH_SECRET']);
  assert.ok(!JSON.stringify([...names]).includes(SECRET));
});

test('checks - versions: 22.x, >=2.40 and a plain major', () => {
  assert.deepEqual(firstVersion('v22.4.1'), [22, 4, 1]);
  assert.equal(versionOk([22, 4, 1], '22.x'), true);
  assert.equal(versionOk([20, 1, 0], '22.x'), false);
  assert.equal(versionOk([2, 102, 0], '>=2.40'), true);
  assert.equal(versionOk([2, 39, 9], '>=2.40'), false);
  assert.equal(versionOk([16, 2, 0], '16'), true);
});

test('checks - present, missing, wrong version, unknown; never a value or the output', () => {
  const root = mkdtempSync(join(tmpdir(), 'appmap-checks-'));
  writeFileSync(join(root, '.env.local'), `FROM_FILE=${SECRET}\n`);
  const items: Requirement[] = [
    { id: 'node', kind: 'cli', name: 'node', description: '', required: true, get: '', check: 'node --version', version: '22.x' },
    { id: 'gh', kind: 'cli', name: 'gh', description: '', required: true, get: '', check: 'gh --version' },
    { id: 'from-env', kind: 'env', name: 'FROM_ENV', description: '', required: true, get: '' },
    { id: 'from-file', kind: 'env', name: 'FROM_FILE', description: '', required: true, get: '' },
    { id: 'nope', kind: 'env', name: 'NOPE', description: '', required: false, get: '' },
    { id: 'redis', kind: 'service', name: 'Redis', description: '', required: false, get: '' },
  ];
  const run = (cmd: string) => (cmd.startsWith('node') ? { ok: true, output: `v20.11.0 ${SECRET}` } : { ok: false, output: SECRET });
  const results = runChecks(root, items, { FROM_ENV: SECRET }, run);
  assert.deepEqual(results, [
    { id: 'node', status: 'wrong-version' },
    { id: 'gh', status: 'missing' },
    { id: 'from-env', status: 'present' },
    { id: 'from-file', status: 'present' },
    { id: 'nope', status: 'missing' },
    { id: 'redis', status: 'unknown' },
  ]);
  assert.ok(!JSON.stringify(results).includes(SECRET));
  assert.match(machineId('my-mac'), /^[0-9a-f]{12}$/);
});

const ORIGIN = 'https://appmap.example.com';

/** A request to the companion, as the AppMap page sends it (or with other headers). */
function call(port: number, method: string, path: string, opts: { origin?: string | null; host?: string; token?: string; body?: unknown } = {}): Promise<{ status: number; headers: Record<string, any>; body: any }> {
  return new Promise((done, fail) => {
    const headers: Record<string, string> = { host: opts.host ?? `127.0.0.1:${port}`, 'content-type': 'application/json' };
    if (opts.origin !== null) headers.origin = opts.origin ?? ORIGIN;
    if (opts.token) headers.authorization = `Bearer ${opts.token}`;
    const req = request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => done({ status: res.statusCode!, headers: res.headers, body: text ? JSON.parse(text) : null }));
    });
    req.on('error', fail);
    req.end(opts.body === undefined ? undefined : JSON.stringify(opts.body));
  });
}

function repoDir(): string {
  const root = mkdtempSync(join(tmpdir(), 'appmap-connect-'));
  const files: Record<string, string> = {
    '.map/appmap.yaml': 'schema_version: 5\nname: bloc\ngithub: atralice/gb\n',
    '.map/requirements.yaml': 'requirements:\n  - { id: node, kind: cli, name: node, description: Node., required: true, get: Install it., check: node --version }\n  - { id: key, kind: env, name: SOME_KEY, description: A key., required: true, get: Ask., secret: true }\n',
  };
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), c);
  }
  execFileSync('git', ['init', '-q'], { cwd: root });
  return root;
}

test('connect - accepts only AppMap: loopback host, the AppMap origin, the private-network preflight, a pairing confirmed in the terminal', async () => {
  const root = repoDir();
  const home = mkdtempSync(join(tmpdir(), 'appmap-home-'));
  const asked: string[] = [];
  let yes = false;
  const c = await startCompanion({ root, origin: ORIGIN, port: 0, home, confirm: async (q) => (asked.push(q), yes), open: () => {}, log: () => {} });
  try {
    assert.equal((await call(c.port, 'GET', '/hello', { origin: 'https://evil.example' })).status, 403);
    assert.equal((await call(c.port, 'GET', '/hello', { host: `attacker.example:${c.port}` })).status, 403);
    const pre = await call(c.port, 'OPTIONS', '/pair');
    assert.equal(pre.status, 204);
    assert.equal(pre.headers['access-control-allow-origin'], ORIGIN);
    assert.equal(pre.headers['access-control-allow-private-network'], 'true');
    assert.deepEqual((await call(c.port, 'GET', '/hello')).body, { app: 'appmap-connect', version: (await call(c.port, 'GET', '/hello')).body.version, repo: 'atralice/gb', paired: false });
    assert.equal((await call(c.port, 'POST', '/checks')).status, 401);
    assert.equal((await call(c.port, 'POST', '/pair', { body: { code: '000000x' } })).status, 403);
    // The right code, but the developer says no in the terminal.
    assert.equal((await call(c.port, 'POST', '/pair', { body: { code: c.code } })).status, 403);
    assert.deepEqual(asked, [`Pair with AppMap at ${ORIGIN} in your browser?`]);
    yes = true;
    const paired = await call(c.port, 'POST', '/pair', { body: { code: c.code } });
    assert.equal(paired.status, 200);
    assert.match(paired.body.token, /^[0-9a-f]{64}$/);
    // Only a hash of the token is on disk.
    const saved = readFileSync(join(home, 'connect.json'), 'utf-8');
    assert.ok(!saved.includes(paired.body.token));
    assert.equal((await call(c.port, 'POST', '/checks', { token: 'wrong' })).status, 401);
    const checks = await call(c.port, 'POST', '/checks', { token: paired.body.token });
    assert.deepEqual(checks.body.results.map((r: any) => r.id), ['node', 'key']);
    assert.ok(['present', 'missing'].includes(checks.body.results[1].status));
    assert.deepEqual(runningCompanion(root, home), { port: c.port });
  } finally {
    await c.close();
  }
});

test('connect - a hand-off writes the prompt to an ignored file and opens Claude Code with it; a new one replaces it', async () => {
  const root = repoDir();
  const home = mkdtempSync(join(tmpdir(), 'appmap-home-'));
  const opened: string[] = [];
  const c = await startCompanion({ root, origin: ORIGIN, port: 0, home, confirm: async () => true, open: (u) => opened.push(u), log: () => {} });
  try {
    const { body: { token } } = await call(c.port, 'POST', '/pair', { body: { code: c.code } });
    const first = await call(c.port, 'POST', '/handoff', { token, body: { prompt: 'Complete ticket #43.', ticket: 43 } });
    assert.equal(first.body.status, 'opened');
    assert.equal(readFileSync(join(root, '.appmap/handoff', `${first.body.id}.md`), 'utf-8'), 'Complete ticket #43.');
    assert.ok(readFileSync(join(root, '.git/info/exclude'), 'utf-8').split('\n').includes('.appmap/'));
    assert.match(opened[0], /^claude-cli:\/\/open\?repo=atralice%2Fgb&q=Read%20\.appmap%2Fhandoff%2F[0-9a-f]+\.md/);
    // The agent made the ticket's branch: the status shows it.
    execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'x'], { cwd: root, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
    execFileSync('git', ['branch', 'claude/43-the-work'], { cwd: root });
    const status = await call(c.port, 'GET', `/handoff/${first.body.id}`, { token });
    assert.equal(status.body.status, 'opened');
    assert.equal(status.body.branch, 'claude/43-the-work');
    const second = await call(c.port, 'POST', '/handoff', { token, body: { prompt: 'Other.', tool: 'claude-desktop' } });
    assert.match(opened[1], /^claude:\/\/code\/new\?q=/);
    assert.equal((await call(c.port, 'GET', `/handoff/${first.body.id}`, { token })).body.status, 'replaced');
    assert.deepEqual(readdirSync(join(root, '.appmap/handoff')), [`${second.body.id}.md`]);
    assert.equal((await call(c.port, 'POST', '/handoff', { token, body: {} })).status, 400);
  } finally {
    await c.close();
  }
});

test('connect - usage events from map usage go through the companion to AppMap', async () => {
  const got: any[] = [];
  const app = createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => (got.push({ auth: req.headers.authorization, body: JSON.parse(b) }), res.writeHead(200).end('{}')));
  });
  await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
  const old = { url: process.env.APPMAP_URL, token: process.env.APPMAP_USAGE_TOKEN };
  process.env.APPMAP_URL = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  process.env.APPMAP_USAGE_TOKEN = 'tok';
  const root = repoDir();
  const c = await startCompanion({ root, origin: ORIGIN, port: 0, home: mkdtempSync(join(tmpdir(), 'appmap-home-')), confirm: async () => true, open: () => {}, log: () => {} });
  try {
    // A browser page cannot post usage.
    assert.equal((await call(c.port, 'POST', '/usage', { body: { kind: 'stop', repo: 'a/b', session: 'ab' } })).status, 403);
    await runUsageHook({ hook_event_name: 'SessionStart', session_id: 's', cwd: root }, undefined, () => ({ port: c.port }));
    assert.deepEqual(got.map((g) => [g.auth, g.body.kind, g.body.repo]), [['Bearer tok', 'session-start', 'atralice/gb']]);
  } finally {
    await c.close();
    app.close();
    process.env.APPMAP_URL = old.url;
    process.env.APPMAP_USAGE_TOKEN = old.token;
    if (old.url === undefined) delete process.env.APPMAP_URL;
    if (old.token === undefined) delete process.env.APPMAP_USAGE_TOKEN;
  }
  assert.ok(existsSync(root));
});

test('connect - a slow gh during a hand-off status does not hold up other requests', async () => {
  const root = repoDir();
  // A `gh` that takes 2 s, first on the PATH.
  const bin = mkdtempSync(join(tmpdir(), 'appmap-bin-'));
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\nsleep 2\necho "[{\\"number\\": 9}]"\n', { mode: 0o755 });
  const oldPath = process.env.PATH;
  process.env.PATH = `${bin}:${oldPath}`;
  const c = await startCompanion({ root, origin: ORIGIN, port: 0, home: mkdtempSync(join(tmpdir(), 'appmap-home-')), confirm: async () => true, open: () => {}, log: () => {} });
  try {
    const { body: { token } } = await call(c.port, 'POST', '/pair', { body: { code: c.code } });
    const { body: { id } } = await call(c.port, 'POST', '/handoff', { token, body: { prompt: 'x', ticket: 43 } });
    execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'x'], { cwd: root, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
    execFileSync('git', ['branch', 'claude/43-work'], { cwd: root });
    const status = call(c.port, 'GET', `/handoff/${id}`, { token });
    const started = Date.now();
    await call(c.port, 'GET', '/hello');
    assert.ok(Date.now() - started < 1000, 'hello answers while gh runs');
    assert.deepEqual(((await status).body), { status: 'opened', tool: 'claude-code', branch: 'claude/43-work', pr: 9 });
  } finally {
    process.env.PATH = oldPath;
    await c.close();
  }
});
