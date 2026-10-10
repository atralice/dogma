// The app map examples (web/examples/app-map): small repos, each with its own .map/, each drawn by the real Map page of
// the local preview, with the same pipeline as a repo's map (loadMap, buildAppMapView, the page). Edit an example's
// YAML, run this again, and reload. examples.json lists them, with what each one shows and what to try.
// Usage: npm run preview:examples --workspace=@appmap/web. Serve web/.preview (launch config map-preview) and open /examples/.
import { execFileSync } from 'child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';

interface Example { slug: string; title: string; note: string; tryIt: string[]; open?: string }

const webDir = resolve(__dirname, '..', '..');
const examplesDir = join(webDir, 'examples', 'app-map');
const examples: Example[] = JSON.parse(readFileSync(join(examplesDir, 'examples.json'), 'utf-8'));
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));

for (const e of examples.filter((x) => !only.length || only.includes(x.slug))) {
  execFileSync(process.execPath, ['--conditions=import', '--require', './scripts/test-setup.cjs', '--import', 'tsx', 'scripts/preview/map-preview.ts', join(examplesDir, e.slug), '--example'], { cwd: webDir, stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`✓ ${e.slug}`);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cards = examples
  .map((e) => `<li><a href="/r/local/${e.slug}/map/${e.open ?? ''}">${esc(e.title)}</a><p>${esc(e.note)}</p><ul>${e.tryIt.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></li>`)
  .join('\n');
mkdirSync(join(webDir, '.preview', 'examples'), { recursive: true });
writeFileSync(
  join(webDir, '.preview', 'examples', 'index.html'),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>App map examples</title>
<style>
:root { color-scheme: dark; --bg: #0b0c0d; --panel: #141617; --line: #2d3236; --ink: #e8eae6; --muted: #a3a9a6; --accent: #cdf162; }
@media (prefers-color-scheme: light) { :root { color-scheme: light; --bg: #f6f6f1; --panel: #fff; --line: #d6d6ce; --ink: #141617; --muted: #5b625e; --accent: #4a6800; } }
body { margin: 0; background: var(--bg); color: var(--ink); font: 14px/21px Geist, system-ui, sans-serif; }
main { max-width: 1080px; margin: 0 auto; padding: 32px 16px; }
h1 { font-size: 28px; line-height: 34px; margin: 0 0 8px; } main > p { color: var(--muted); max-width: 720px; margin: 0 0 24px; }
ol { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
ol > li { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 16px; }
a { color: var(--accent); font-weight: 600; font-size: 16px; text-decoration: none; } a:hover { text-decoration: underline; }
ol p { color: var(--muted); margin: 8px 0; } ul { margin: 0; padding-left: 18px; color: var(--muted); font-size: 13px; }
</style></head><body><main><h1>App map examples</h1>
<p>Each example is a small repo with its own map files, drawn by the real Map page, as a repo's map is. Edit its YAML in web/examples/app-map/&lt;name&gt;/.map, run <code>npm run preview:examples --workspace=@appmap/web</code>, and reload.</p>
<ol>
${cards}
</ol></main></body></html>`,
);
console.log(`✓ ${examples.length} examples. Serve web/.preview and open /examples/`);
