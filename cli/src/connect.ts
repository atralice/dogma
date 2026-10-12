import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'http';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { execFile, spawn } from 'child_process';
import { promisify as run } from 'util';
import { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { createInterface } from 'readline';
import { loadMap } from '@appmap/core';
import { NodeFSAdapter } from './fs-adapter.js';
import { machineId, runChecks, type CheckResult, type Runner } from './local-checks.js';
import { cleanSplit, COUNTS, DEFAULT_HARNESS, HARNESS_ID, repoName, sendUsage, usageTarget, USAGE_KINDS, type UsageEvent } from './usage.js';
import { VERSION } from './version.js';

// `map connect`: the local companion (spec 5j, docs/design/MAP_CONNECT.md). Optional. It binds to 127.0.0.1, accepts
// only the AppMap origin, pairs once with a confirmation in the terminal, and then lets the page:
// - hand a prompt to the developer's agent tool (Claude Code or Claude desktop opens with it; the developer presses Enter),
// - run the local checks of the environment requirements (present, missing or wrong version; never a value),
// - and it passes the plugin's usage events on to AppMap.
// It never takes a command from the page, never writes to the repo except its own ignored .appmap/ folder, and has no
// trigger, schedule or queue: one hand-off at a time.

export const DEFAULT_PORT = 47820;

export interface ConnectOptions {
  root: string;
  /** The AppMap web app's origin, e.g. https://appmap.example.com. */
  origin: string;
  port?: number;
  /** Asks in the terminal; tests answer for the person. */
  confirm?: (question: string) => Promise<boolean>;
  /** Opens a URL on this machine. */
  open?: (url: string) => void;
  run?: Runner;
  /** Where the pairing is kept. */
  home?: string;
  log?: (line: string) => void;
}

export interface Handoff {
  id: string;
  ticket?: number;
  status: 'opened' | 'replaced';
  tool: 'claude-code' | 'claude-desktop';
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** `open` on macOS, `xdg-open` on Linux, `start` on Windows. */
export function openUrl(url: string): void {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  spawn(cmd, args as string[], { stdio: 'ignore', detached: true }).unref();
}

function terminalConfirm(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((done) => rl.question(`${question} [y/N] `, (a) => {
    rl.close();
    done(/^y(es)?$/i.test(a.trim()));
  }));
}

const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(body));
};

async function readBody(req: IncomingMessage, max = 64 * 1024): Promise<any> {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > max) throw new Error('too large');
  }
  return text ? JSON.parse(text) : {};
}

/** The ignored folder for hand-off files: `.appmap/` in the repo, listed in .git/info/exclude so that it never reaches a commit. */
function handoffDir(root: string): string {
  const dir = join(root, '.appmap', 'handoff');
  mkdirSync(dir, { recursive: true });
  const exclude = join(root, '.git', 'info', 'exclude');
  if (existsSync(join(root, '.git'))) {
    mkdirSync(join(root, '.git', 'info'), { recursive: true });
    const text = existsSync(exclude) ? readFileSync(exclude, 'utf-8') : '';
    if (!text.split('\n').includes('.appmap/')) appendFileSync(exclude, `${text && !text.endsWith('\n') ? '\n' : ''}.appmap/\n`);
  }
  return dir;
}

/**
 * The branch and pull request of a hand-off's ticket, when the agent made them: `claude/43-...` or `43-...`. Async, so a
 * slow `gh` never holds up the companion's other requests.
 */
async function ticketWork(root: string, ticket: number): Promise<{ branch?: string; pr?: number }> {
  try {
    const { stdout } = await run(execFile)('git', ['-C', root, 'for-each-ref', '--format=%(refname:short)', 'refs/heads']);
    const branch = stdout.split('\n').find((b) => new RegExp(`(^|/)${ticket}-`).test(b));
    if (!branch) return {};
    try {
      const { stdout: prs } = await run(execFile)('gh', ['pr', 'list', '--head', branch, '--json', 'number', '--limit', '1'], { cwd: root, timeout: 10_000 });
      return { branch, pr: JSON.parse(prs)[0]?.number };
    } catch {
      return { branch };
    }
  } catch {
    return {};
  }
}

export interface Companion {
  server: Server;
  port: number;
  code: string;
  close(): Promise<void>;
}

/** Starts the companion. Resolves when it listens. */
export async function startCompanion(o: ConnectOptions): Promise<Companion> {
  const origin = new URL(o.origin).origin;
  const home = o.home ?? join(homedir(), '.appmap');
  const file = join(home, 'connect.json');
  const confirm = o.confirm ?? terminalConfirm;
  const open = o.open ?? openUrl;
  const log = o.log ?? ((l: string) => console.log(l));
  const run = o.run;
  let code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  let tries = 0;
  let tokenHash: string | null = (() => {
    try {
      const saved = JSON.parse(readFileSync(file, 'utf-8'));
      return saved.root === o.root && saved.origin === origin ? saved.tokenHash : null;
    } catch {
      return null;
    }
  })();
  let handoff: Handoff | null = null;
  const pending: UsageEvent[] = [];
  const repo = repoName(o.root);
  let port = o.port ?? DEFAULT_PORT;

  const save = () => {
    mkdirSync(home, { recursive: true });
    writeFileSync(file, JSON.stringify({ root: o.root, origin, port, tokenHash, pid: process.pid }), { mode: 0o600 });
  };
  const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Private-Network': 'true', Vary: 'Origin' };

  const authorized = (req: IncomingMessage) => {
    const got = Buffer.from(sha(String(req.headers.authorization ?? '').replace(/^Bearer /, '')));
    return tokenHash !== null && timingSafeEqual(got, Buffer.from(tokenHash));
  };

  const server = createServer(async (req, res) => {
    try {
      // DNS rebinding: only a loopback Host.
      const host = String(req.headers.host ?? '');
      if (!new RegExp(`^(127\\.0\\.0\\.1|localhost):${port}$`).test(host)) return json(res, 403, { error: 'Bad host.' });
      const url = new URL(req.url ?? '/', `http://${host}`);
      const fromPage = req.headers.origin !== undefined;
      // Usage events come from `map usage` on this machine: no browser origin, loopback only.
      if (url.pathname === '/usage' && req.method === 'POST' && !fromPage) {
        const e = await readBody(req, 4096);
        const place = typeof e?.repo === 'string' ? { repo: e.repo } : typeof e?.folder === 'string' ? { folder: e.folder } : null;
        if (!USAGE_KINDS.includes(e?.kind) || !place || typeof e?.session !== 'string') return json(res, 400, { error: 'Bad event.' });
        const harness = typeof e.harness === 'string' && HARNESS_ID.test(e.harness) ? e.harness : DEFAULT_HARNESS;
        const split = cleanSplit(e.split);
        const event: UsageEvent = { kind: e.kind, ...place, session: e.session, at: String(e.at), harness, ...Object.fromEntries(COUNTS.filter((k) => Number.isSafeInteger(e[k])).map((k) => [k, e[k]])), ...(split && { split }) };
        pending.push(event);
        if (pending.length > 1000) pending.shift();
        const target = usageTarget();
        while (target && pending.length && (await sendUsage(pending[0], target))) pending.shift();
        return json(res, 202, { queued: pending.length });
      }
      if (url.pathname === '/usage') return json(res, 403, { error: 'Usage events come from map usage on this machine, not from a page.' });
      if (req.headers.origin !== origin) return json(res, 403, { error: 'Only AppMap can use this companion.' });
      if (req.method === 'OPTIONS') {
        return res.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '600' }).end();
      }
      if (url.pathname === '/hello' && req.method === 'GET') return json(res, 200, { app: 'appmap-connect', version: VERSION, repo, paired: tokenHash !== null }, cors);
      if (url.pathname === '/pair' && req.method === 'POST') {
        const body = await readBody(req);
        if (String(body.code ?? '') !== code) {
          if (++tries >= 5) {
            code = String(randomInt(0, 1_000_000)).padStart(6, '0');
            tries = 0;
            log(`Too many wrong codes. The new pairing code is ${code}.`);
          }
          return json(res, 403, { error: 'Wrong code.' }, cors);
        }
        if (!(await confirm(`Pair with AppMap at ${origin} in your browser?`))) return json(res, 403, { error: 'The developer said no in the terminal.' }, cors);
        const token = randomBytes(32).toString('hex');
        tokenHash = sha(token);
        save();
        log('Paired.');
        return json(res, 200, { token }, cors);
      }
      if (!authorized(req)) return json(res, 401, { error: 'Pair this machine first.' }, cors);

      if (url.pathname === '/handoff' && req.method === 'POST') {
        const body = await readBody(req);
        if (typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 200_000) return json(res, 400, { error: 'No prompt.' }, cors);
        const tool: Handoff['tool'] = body.tool === 'claude-desktop' ? 'claude-desktop' : 'claude-code';
        const dir = handoffDir(o.root);
        // One hand-off at a time: a new click replaces the last one and its file.
        if (handoff) {
          handoff.status = 'replaced';
          if (existsSync(join(dir, `${handoff.id}.md`))) unlinkSync(join(dir, `${handoff.id}.md`));
        }
        const id = randomBytes(6).toString('hex');
        writeFileSync(join(dir, `${id}.md`), body.prompt);
        const short = `Read .appmap/handoff/${id}.md in this repo and follow it. It is the prompt that I handed to you from AppMap.`;
        const link = tool === 'claude-desktop' ? `claude://code/new?q=${encodeURIComponent(short)}` : `claude-cli://open?repo=${encodeURIComponent(repo ?? '')}&q=${encodeURIComponent(short)}`;
        open(link);
        handoff = { id, status: 'opened', tool, ...(Number.isSafeInteger(body.ticket) && { ticket: body.ticket }) };
        log(`Handed a prompt to ${tool === 'claude-desktop' ? 'Claude desktop' : 'Claude Code'}. Press Enter there to run it.`);
        return json(res, 200, { id, status: 'opened' }, cors);
      }
      if (url.pathname.startsWith('/handoff/') && req.method === 'GET') {
        const id = url.pathname.slice('/handoff/'.length);
        if (!handoff || (handoff.id !== id)) return json(res, 200, { status: 'replaced' }, cors);
        const current = handoff;
        return json(res, 200, { status: current.status, tool: current.tool, ...(current.ticket !== undefined ? await ticketWork(o.root, current.ticket) : {}) }, cors);
      }
      if (url.pathname === '/checks' && req.method === 'POST') {
        const map = await loadMap(new NodeFSAdapter(), join(o.root, '.map'));
        const results: CheckResult[] = runChecks(o.root, map.requirements ?? [], process.env, run);
        return json(res, 200, { machine: machineId(), at: new Date().toISOString(), results }, cors);
      }
      return json(res, 404, { error: 'Not found.' }, cors);
    } catch (error) {
      return json(res, 400, { error: error instanceof Error && error.message === 'too large' ? 'Too large.' : 'Bad request.' });
    }
  });

  await new Promise<void>((resolve, reject) => {
    const tryListen = (p: number, left: number) => {
      server.once('error', (e: NodeJS.ErrnoException) => (e.code === 'EADDRINUSE' && left > 0 ? tryListen(p + 1, left - 1) : reject(e)));
      server.listen(p, '127.0.0.1', () => {
        port = (server.address() as { port: number }).port;
        resolve();
      });
    };
    tryListen(port, o.port === 0 ? 0 : 9);
  });
  save();
  return {
    server,
    port,
    get code() {
      return code;
    },
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

/** The running companion for `root`, from ~/.appmap/connect.json, when its process lives. */
export function runningCompanion(root: string, home: string = join(homedir(), '.appmap')): { port: number } | null {
  try {
    const saved = JSON.parse(readFileSync(join(home, 'connect.json'), 'utf-8'));
    if (saved.root !== root) return null;
    process.kill(saved.pid, 0);
    return { port: saved.port };
  } catch {
    return null;
  }
}
