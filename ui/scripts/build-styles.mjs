// After `vite build`: StyleX emits its aggregated CSS in dist/assets, and so do the stylesheets the library imports
// (the base styles of React Flow, for the app map). Publish them as one file at the stable path consumers import:
// dist/styles.css.
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const assets = resolve(root, 'dist/assets');
// StyleX writes into dist/assets when the library imports no stylesheet, else into the CSS file Vite writes for
// those imports (dist/index.css). Take all of them.
const dist = resolve(root, 'dist');
const files = [
  ...(existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.css')).map((f) => resolve(assets, f)) : []),
  ...readdirSync(dist).filter((f) => f.endsWith('.css') && f !== 'styles.css').map((f) => resolve(dist, f)),
];
if (files.length === 0) {
  console.error('expected CSS in dist or dist/assets, found none');
  process.exit(1);
}
writeFileSync(resolve(root, 'dist/styles.css'), files.sort().map((f) => readFileSync(f, 'utf-8')).join('\n'));
for (const f of files) if (!f.startsWith(assets)) rmSync(f);
rmSync(assets, { recursive: true, force: true });
copyFileSync(resolve(root, 'src/tokens/tokens.json'), resolve(root, 'dist/tokens.json'));
console.log('styles: dist/styles.css');
