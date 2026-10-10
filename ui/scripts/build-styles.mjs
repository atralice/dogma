// After `vite build`: StyleX emits its aggregated CSS in dist/assets, and so do the stylesheets the library imports
// (the base styles of React Flow, for the app map). Publish them as one file at the stable path consumers import:
// dist/styles.css.
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const assets = resolve(root, 'dist/assets');
const css = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.css')) : [];
if (css.length === 0) {
  console.error('expected CSS in dist/assets, found none');
  process.exit(1);
}
writeFileSync(resolve(root, 'dist/styles.css'), css.sort().map((f) => readFileSync(resolve(assets, f), 'utf-8')).join('\n'));
rmSync(assets, { recursive: true, force: true });
copyFileSync(resolve(root, 'src/tokens/tokens.json'), resolve(root, 'dist/tokens.json'));
console.log('styles: dist/styles.css');
