// Local, interactive preview of the Map page for a repo on disk, with no GitHub sign-in.
// Usage: npm run preview:map --workspace=@appmap/web [-- /path/to/repo]   (default: this repo)
// Writes web/.preview/r/<owner>/<repo>/{,map,decisions,tickets,control,control/e2e,{f,s,z}/<id>/e2e}/index.html at the app's own paths, so the
// header links work. Serve web/.preview (launch config map-preview) and open http://localhost:5180.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { loadMap, personByGithub, type VirtualFS } from '@appmap/core';
import { execFileSync } from 'child_process';
import { buildMapGraphs } from '@/lib/map-graph';
import { buildControlView, buildDecisionsView, buildGlance } from '@/lib/glance';
import { ticketContext } from '@/lib/ticket-context';
import { buildE2EDashboard, buildE2ETabView, type E2ETabView } from '@/lib/e2e-dashboard';
import type { Ticket } from '@/lib/ticket-prompt';
import { validate } from '@appmap/core';

const webDir = resolve(__dirname, '..', '..');
const projectRoot = resolve(webDir, '..');
const target = resolve(process.argv[2] ?? projectRoot);
const outDir = join(webDir, '.preview');

const diskFS: VirtualFS = {
  async readFile(path) {
    return existsSync(path) ? readFileSync(path, 'utf-8') : null;
  },
  async exists(path) {
    return existsSync(path);
  },
  async readDir(path) {
    return existsSync(path) ? readdirSync(path) : [];
  },
};

async function main() {
  const map = await loadMap(diskFS, join(target, '.map'));
  const fatal = map.errors.filter((e) => e.fatal);
  if (fatal.length) throw new Error(`Can't load ${target}/.map: ${fatal.map((e) => `${e.file}: ${e.error}`).join('; ')}`);
  const [owner, repo] = (map.config.github ?? `local/${map.config.name}`).split('/');

  mkdirSync(outDir, { recursive: true });
  await build({
    entryPoints: [join(__dirname, 'client.tsx')],
    outfile: join(outDir, 'preview.js'),
    bundle: true,
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
    alias: {
      'next/link': join(webDir, 'scripts/screenshots/stubs/link.tsx'),
      'next/navigation': join(webDir, 'scripts/screenshots/stubs/navigation.ts'),
      '@': join(webDir, 'src'),
    },
    define: { 'process.env.NODE_ENV': '"development"', 'process.platform': '"browser"' },
    loader: { '.css': 'empty' },
    logLevel: 'warning',
  });

  // The preview has no sign-in: act as the local git user's GitHub login when `gh` knows it.
  let login: string | undefined;
  try {
    login = execFileSync('gh', ['api', 'user', '--jq', '.login'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {}
  const person = personByGithub(map, login);
  const actor = person ? { personId: person.id, name: person.name, login } : login ? { name: login, login } : null;
  // Open issues through `gh`, as the Tickets page reads them through the GitHub API. None without `gh`.
  let tickets: Ticket[] | null = null;
  try {
    const issues = JSON.parse(
      execFileSync('gh', ['issue', 'list', '--repo', `${owner}/${repo}`, '--state', 'open', '--limit', '100', '--json', 'number,title,url,body,labels'], {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
    );
    tickets = issues.map((i: any) => ({ number: i.number, title: i.title, url: i.url, body: i.body ?? '', labels: i.labels.map((l: { name: string }) => l.name) }));
  } catch {}
  // The E2E tests tab of each present feature, surface and zone, by path (`f/<id>/e2e`). Their overview pages need the
  // GitHub API or a server action, so the preview has only this tab.
  const ROUTE = { feature: 'f', surface: 's', zone: 'z' } as const;
  const e2eTabs: Record<string, E2ETabView> = {};
  for (const [kind, items] of [['feature', map.features], ['surface', map.surfaces], ['zone', map.zones]] as const) {
    for (const { data } of items) {
      const view = buildE2ETabView(map, `${kind}:${data.id}`);
      if (view) e2eTabs[`${ROUTE[kind]}/${view.id}/e2e`] = view;
    }
  }
  const warnings = (({ errors, warnings }) => [...errors, ...warnings])(validate(map));
  const data = JSON.stringify({
    owner,
    repo,
    config: map.config,
    actor,
    glance: buildGlance(map, warnings),
    graphs: buildMapGraphs(map),
    decisions: buildDecisionsView(map),
    control: buildControlView(map),
    e2e: buildE2EDashboard(map),
    e2eTabs,
    tickets,
    ticketContexts: Object.fromEntries((tickets ?? []).map((t) => [t.number, ticketContext(map, t)])),
  }).replace(/</g, '\\u003c');
  const css = readFileSync(join(projectRoot, 'ui/dist/styles.css'), 'utf-8');
  const reset = readFileSync(join(webDir, 'src/app/reset.css'), 'utf-8');
  const html = (title: string) => `<!DOCTYPE html>
<html lang="en" data-theme="dark" style="color-scheme: dark;">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · ${map.config.name}</title>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>${reset}</style>
  <style>${css}</style>
</head>
<body style="margin: 0; font-family: Geist, system-ui, sans-serif; font-size: 14px; line-height: 21px; -webkit-font-smoothing: antialiased;">
  <div id="root"></div>
  <script>window.__APPMAP_PREVIEW__ = ${data};</script>
  <script src="/preview.js"></script>
</body>
</html>`;
  const base = join(outDir, 'r', owner, repo);
  const pages = [['', 'Product'], ['map', 'Map'], ['decisions', 'Decisions'], ['tickets', 'Tickets'], ['control', 'Control'], ['control/e2e', 'E2E tests']];
  for (const [path, view] of Object.entries(e2eTabs)) pages.push([path, `${view.title} · E2E tests`]);
  for (const [dir, title] of pages) {
    mkdirSync(join(base, dir), { recursive: true });
    writeFileSync(join(base, dir, 'index.html'), html(title));
  }
  writeFileSync(join(outDir, 'index.html'), `<!DOCTYPE html><meta http-equiv="refresh" content="0; url=/r/${owner}/${repo}/map/">`);
  console.log(`✓ Preview of ${map.config.name} in ${outDir}. Serve it on port 5180 and open http://localhost:5180/r/${owner}/${repo}/map/`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
