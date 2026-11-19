// map dev (D-72): AppMap's own server for one app, with no change to the app. It builds the app's components with Vite,
// from the app's own folder, and serves:
//   /__map/       the map, and /__map/data.json, read from .map on each request
//   /__map/decisions, /__map/plans   the blueprint (D-78): it opens first in a repo with a blueprint
//   /__scene?id=  one story of .map/scenes, live (dev/scene.tsx)
//   /index.json   the stories, in Storybook's index format, so the map finds them
//   /pictures/    the pictures of .map/pictures
import { execFileSync } from 'child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import { homedir } from 'os';
import { extname, join, resolve, sep } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { buildGraph, controlFor, flowNodes, flowsOf, loadMap, type AppMap } from '@appmap/core';
import { NodeFSAdapter } from './fs-adapter.js';
import { blueprintFs } from './cli-adapter.js';
import { decisionsData, planFiles, planPulls, plansData, viewer, writeAnswer } from './blueprint-view.js';

// cli/dev: the map page, the scene page and the Next.js stand-ins. The bundle (cli/bin) and tsc's output (cli/dist)
// both sit next to it.
const here = fileURLToPath(new URL('../dev/', import.meta.url));

// Vite cannot go in the bundled CLI: map dev installs it once into a cache folder of the user (D-75).
const TOOLS = {
  vite: '7.3.7',
  '@vitejs/plugin-react': '5.1.2',
  '@testing-library/dom': '10.4.1',
  '@testing-library/user-event': '14.6.1',
};
function tools(): string {
  const dir = join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'appmap', 'dev');
  const pkg = JSON.stringify({ private: true, dependencies: TOOLS }, null, 2);
  if (existsSync(join(dir, 'node_modules', '.package-lock.json')) && readFileSync(join(dir, 'package.json'), 'utf8') === pkg) return dir;
  console.log(`Installing Vite for map dev into ${dir} (once)…`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), pkg);
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: dir, stdio: 'inherit' });
  return dir;
}

// The app's path aliases (tsconfig paths): an exact name first, then the longest prefix.
function aliases(app: string) {
  const file = join(app, 'tsconfig.json');
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const paths: Record<string, string[]> = JSON.parse(text).compilerOptions?.paths ?? {};
  const escape = (s: string) => s.replace(/[.@]/g, '\\$&');
  return Object.entries(paths)
    .sort(([a], [b]) => Number(a.includes('*')) - Number(b.includes('*')) || b.length - a.length)
    .map(([from, [to]]) =>
      from.endsWith('/*')
        ? { find: new RegExp(`^${escape(from.slice(0, -1))}`), replacement: `${join(app, to.slice(0, -1))}/` }
        : { find: new RegExp(`^${escape(from)}$`), replacement: join(app, to) });
}

// Next.js modules that need a server or a router: a small stand-in for a scene. storybook/test is the play steps' module.
const standIn = (name: string, file: string) => ({ find: new RegExp(`^${name}$`), replacement: join(here, 'next', file) });
const STAND_INS = [
  standIn('next/navigation', 'navigation.ts'),
  standIn('next/link', 'link.tsx'),
  standIn('next/image', 'image.tsx'),
  standIn('next/font/local', 'font.ts'),
  standIn('next/font/google', 'font.ts'),
  standIn('next/dynamic', 'dynamic.tsx'),
  standIn('next/headers', 'server.ts'),
  standIn('next/cache', 'server.ts'),
  standIn('server-only', 'server.ts'),
  standIn('storybook/test', 'test.ts'),
];

// A server action ("use server") runs on the server and reads the database: the browser gets a stub with the same
// exports, and the scene says what it returns (dev/scene.tsx).
const stubServerActions = (app: string) => ({
  name: 'appmap-stub-server-actions',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!id.startsWith(app) || id.includes('node_modules') || !/^\s*["']use server["']/.test(code)) return null;
    const names = [...code.matchAll(/export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/g)].map(m => m[1]);
    return names.map(n => `export const ${n} = (...a) => globalThis.__storyAction(${JSON.stringify(n)}, a);`).join('\n');
  },
});

/** What the map page reads: the graph of the map, and for each screen its code files, its last change and its feature. */
export function mapData(map: AppMap, app: string) {
  const graph = buildGraph(map);
  const people = new Map((map.config.people ?? []).map(p => [p.id, p.name]));
  const entry: Record<string, string[]> = {};
  const changed: Record<string, string> = {};
  for (const { data: n } of map.nodes ?? []) {
    const files = Array.isArray(n?.entry) ? n.entry.filter((f): f is string => typeof f === 'string') : [];
    if (!files.length) continue;
    entry[n.id] = files;
    try {
      changed[n.id] = execFileSync('git', ['-C', app, 'log', '-1', '--format=%cs', '--', ...files], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {}
  }
  const features = Object.fromEntries(map.features.map(({ data: f }) => [f.id, {
    title: f.title,
    owners: (f.owners ?? []).map(o => people.get(o) ?? o),
    critical: controlFor(map, `feature:${f.id}`).critical,
    decisions: map.decisions.filter(d => d.data.scope === `feature:${f.id}`).map(d => ({ id: d.data.id, title: d.data.title, answer: d.data.answer ? String(d.data.answer.value) : '' })),
  }]));
  return {
    ...graph,
    name: map.config.name,
    surfaces: map.surfaces.filter(s => !s.data.deprecated).map(s => ({ id: s.data.id, title: s.data.title })),
    zones: (map.zones ?? []).map(z => ({ id: z.data.id, title: z.data.title, surface: z.data.surface })),
    flows: flowsOf(map).map(f => ({ id: f.id, title: f.title, steps: flowNodes(map, f).map(s => s.node) })),
    roles: (map.config.audiences ?? []).map(a => ({ id: a.id, title: a.title })),
    entry,
    changed,
    features,
  };
}

/** The stories of .map/scenes in Storybook's index format: the map reads the `map:` tags and the component file. */
export function storyIndex(map: AppMap) {
  const entries: Record<string, object> = {};
  for (const scene of map.scenes ?? []) for (const s of scene.stories) entries[s.id] = { id: s.id, type: 'story', title: s.title, name: s.name, tags: s.tags, componentPath: s.componentPath };
  return { v: 5, entries };
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
function send(res: ServerResponse, file: string) {
  if (!existsSync(file)) return void ((res.statusCode = 404), res.end());
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
  createReadStream(file).pipe(res);
}
const json = (res: ServerResponse, value: unknown) => (res.setHeader('Content-Type', 'application/json'), res.end(JSON.stringify(value)));

/** A write comes only from a page of this server: another site in the browser cannot send one. */
export function sameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return false;
  try {
    const from = new URL(origin);
    // A site that points its own name at this computer gets the same origin and host: only a local name counts.
    return from.host === host && ['localhost', '127.0.0.1', '[::1]'].includes(from.hostname);
  } catch {
    return false;
  }
}
const body = (req: IncomingMessage) => new Promise<string>((ok, fail) => {
  let text = '';
  req.on('data', c => (text += c));
  req.on('end', () => ok(text));
  req.on('error', fail);
});

export async function dev(appArg: string, port: number): Promise<void> {
  const app = resolve(appArg);
  const mapDir = join(app, '.map');
  if (!existsSync(join(mapDir, 'appmap.yaml'))) throw new Error(`No AppMap in ${app}: run map init first.`);
  const cache = tools();
  const { createServer } = await import(pathToFileURL(join(cache, 'node_modules/vite/dist/node/index.js')).href);
  const { default: react } = await import(pathToFileURL(join(cache, 'node_modules/@vitejs/plugin-react/dist/index.js')).href);
  const load = () => loadMap(new NodeFSAdapter(), mapDir, blueprintFs(app));
  // Tailwind and other PostCSS plugins look for sources from the folder they run in: the app's.
  process.chdir(app);

  const appmap = {
    name: 'appmap',
    configureServer(server: { middlewares: { use: Function }; transformIndexHtml: (url: string, html: string) => Promise<string> }) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = new URL(req.url ?? '/', 'http://x');
        // In a repo with a blueprint, the Decisions page opens first (D-83).
        if (url.pathname === '/') return void (res.writeHead(302, { Location: (await load()).blueprint ? '/__map/decisions' : '/__map/' }), res.end());
        if (url.pathname === '/__map/' || url.pathname === '/__map/index.html') return send(res, join(here, 'map.html'));
        if (url.pathname === '/__map/data.json') {
          const map = await load();
          return json(res, { ...mapData(map, app), blueprint: !!map.blueprint });
        }
        if (url.pathname === '/__map/decisions' || url.pathname === '/__map/plans') return send(res, join(here, 'blueprint.html'));
        if (url.pathname === '/__map/decisions.json') {
          const map = await load();
          return json(res, { ...decisionsData(map, app), viewer: await viewer(map, app) });
        }
        if (url.pathname === '/__map/plans.json') {
          const map = await load();
          // gh is slow: with no plan, the page does not wait for it.
          const pulls = planFiles(app).length ? await planPulls(app) : new Map();
          return json(res, { name: map.config.name, plans: plansData(map, app, pulls) });
        }
        if (url.pathname === '/__map/answer' && req.method === 'POST') {
          if (!sameOrigin(req.headers.origin, req.headers.host)) return void ((res.statusCode = 403), res.end());
          try {
            const map = await load();
            const input = JSON.parse(await body(req));
            const { person } = await viewer(map, app);
            const today = new Date().toISOString().slice(0, 10);
            return json(res, { ok: true, message: writeAnswer(map, app, { uid: String(input.uid), value: String(input.value), text: String(input.text ?? ''), lang: String(input.lang ?? '') }, person, today) });
          } catch (e) {
            res.statusCode = 400;
            return json(res, { ok: false, message: (e as Error).message });
          }
        }
        if (url.pathname === '/index.json') return json(res, storyIndex(await load()));
        if (url.pathname.startsWith('/pictures/')) {
          // Only files of the app: a path with .. stops here.
          const file = resolve(app, decodeURIComponent(url.pathname.slice('/pictures/'.length)));
          return file.startsWith(app + sep) ? send(res, file) : void ((res.statusCode = 404), res.end());
        }
        if (url.pathname === '/__scene') {
          const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0"><div id="scene-root"></div><script type="module" src="/@fs${join(here, 'scene.tsx')}"></script></body></html>`;
          res.setHeader('Content-Type', 'text/html');
          return res.end(await server.transformIndexHtml(req.url ?? '/__scene', html));
        }
        next();
      });
    },
  };

  const testing = (name: string) => ({ find: new RegExp(`^${name.replace('/', '\\/')}$`), replacement: join(cache, 'node_modules', name) });
  const server = await createServer({
    configFile: false,
    root: app,
    appType: 'custom',
    plugins: [stubServerActions(app), react(), appmap],
    resolve: { alias: [...STAND_INS, testing('@testing-library/dom'), testing('@testing-library/user-event'), ...aliases(app)], dedupe: ['react', 'react-dom'] },
    // No environment value reaches the browser (D-73): the build of the scenes may be hosted.
    define: { 'process.env.NODE_ENV': '"development"', 'process.env': '{}' },
    optimizeDeps: { entries: ['.map/scenes/**/*.stories.tsx'] },
    server: { port, strictPort: true, fs: { allow: [app, here, cache] } },
  });
  await server.listen();
  console.log(`AppMap for ${app}: http://localhost:${port}/__map/`);
}
