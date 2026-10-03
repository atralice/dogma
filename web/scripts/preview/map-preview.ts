// Local, interactive preview of the Map page for a repo on disk, with no GitHub sign-in.
// Usage: npm run preview:map --workspace=@appmap/web [-- /path/to/repo]   (default: this repo)
// Writes web/.preview/r/<owner>/<repo>/{,map,decisions,tickets,control}/index.html at the app's own paths, so the
// header links work. Serve web/.preview (launch config map-preview) and open http://localhost:5180.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { loadMap, personByGithub, type VirtualFS } from '@appmap/core';
import { execFileSync } from 'child_process';
import { buildMapGraphs } from '@/lib/map-graph';
import { buildControlView, buildDecisionsView, buildGlance } from '@/lib/glance';
import { activityDays, ACTIVITY_WEEKS, buildGlanceHistory, HISTORY_POINTS, treeFS, type ActivityDay, type GlanceHistory, type MapSnapshot } from '@/lib/glance-history';
import { ticketContext } from '@/lib/ticket-context';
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

/** The Repo Glance trend from the local git history of `.map/`, as the app reads it from GitHub. Null outside git. */
async function localHistory(map: Awaited<ReturnType<typeof loadMap>>): Promise<GlanceHistory | null> {
  const git = (...args: string[]) => execFileSync('git', ['-C', target, ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
  try {
    const commits = git('log', `-n${HISTORY_POINTS}`, '--format=%H%x09%cI', 'HEAD', '--', '.map').trim().split('\n').filter(Boolean);
    const snapshots: MapSnapshot[] = [];
    for (const line of commits) {
      const [sha, at] = line.split('\t');
      const paths = git('ls-tree', '-r', '--name-only', sha, '--', '.map').trim().split('\n').filter(Boolean);
      snapshots.push({ sha, at, map: await loadMap(treeFS(paths, async path => git('show', `${sha}:${path}`)), '.map') });
    }
    // The map on disk is the current point, with uncommitted changes.
    return buildGlanceHistory(snapshots, { sha: 'working-tree', at: new Date().toISOString(), map });
  } catch {
    return null;
  }
}

/** Commits per day on HEAD for the activity calendar, from local git. Null outside git. */
function localActivity(): ActivityDay[] | null {
  try {
    const dates = execFileSync('git', ['-C', target, 'log', `--since=${ACTIVITY_WEEKS} weeks ago`, '--format=%cI', 'HEAD'], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
    return activityDays(dates.trim().split('\n').filter(Boolean), new Date());
  } catch {
    return null;
  }
}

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
  const warnings = (({ errors, warnings }) => [...errors, ...warnings])(validate(map));
  const data = JSON.stringify({
    owner,
    repo,
    config: map.config,
    actor,
    glance: buildGlance(map, warnings),
    history: await localHistory(map),
    activity: localActivity(),
    graphs: buildMapGraphs(map),
    decisions: buildDecisionsView(map),
    control: buildControlView(map),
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
  for (const [dir, title] of [['', 'Product'], ['map', 'Map'], ['decisions', 'Decisions'], ['tickets', 'Tickets'], ['control', 'Control']]) {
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
