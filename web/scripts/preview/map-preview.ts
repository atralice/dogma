// Local, interactive preview of the Map page for a repo on disk, with no GitHub sign-in.
// Usage: npm run preview:map --workspace=@appmap/web [-- /path/to/repo]   (default: this repo)
// Writes web/.preview/map.html. Open it in a browser.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { loadMap, personByGithub, type VirtualFS } from '@appmap/core';
import { execFileSync } from 'child_process';
import { buildMapGraphs } from '@/lib/map-graph';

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
    outfile: join(outDir, 'map.js'),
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
  const data = JSON.stringify({ owner, repo, config: map.config, graphs: buildMapGraphs(map), actor }).replace(/</g, '\\u003c');
  const css = readFileSync(join(projectRoot, 'ui/dist/styles.css'), 'utf-8');
  const reset = readFileSync(join(webDir, 'src/app/reset.css'), 'utf-8');
  writeFileSync(
    join(outDir, 'map.html'),
    `<!DOCTYPE html>
<html lang="en" data-theme="dark" style="color-scheme: dark;">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Map · ${map.config.name}</title>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>${reset}</style>
  <style>${css}</style>
</head>
<body style="margin: 0; font-family: Geist, system-ui, sans-serif; font-size: 14px; line-height: 21px; -webkit-font-smoothing: antialiased;">
  <div id="root"></div>
  <script>window.__APPMAP_PREVIEW__ = ${data};</script>
  <script src="map.js"></script>
</body>
</html>`
  );
  console.log(`✓ Map preview of ${map.config.name}: ${join(outDir, 'map.html')}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
