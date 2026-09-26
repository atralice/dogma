// After `vite build`: StyleX emits its aggregated CSS as dist/assets/stylex.css (the library has no
// other CSS). Publish it at the stable path consumers import: dist/styles.css.
import { copyFileSync, existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const assets = resolve(root, 'dist/assets');
const css = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.css')) : [];
if (css.length !== 1) {
  console.error(`expected one CSS asset in dist/assets, found ${css.length}`);
  process.exit(1);
}
renameSync(resolve(assets, css[0]), resolve(root, 'dist/styles.css'));
rmSync(assets, { recursive: true, force: true });
copyFileSync(resolve(root, 'src/tokens/tokens.json'), resolve(root, 'dist/tokens.json'));
console.log('styles: dist/styles.css');
