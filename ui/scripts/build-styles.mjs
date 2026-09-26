// Bundles src/styles/index.css (and the files it @imports, in order) into dist/styles.css,
// and copies tokens.json next to it.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const IMPORT = /^@import\s+['"](.+?)['"];\s*$/gm;

function inline(file, seen = new Set()) {
  if (seen.has(file)) return '';
  seen.add(file);
  const css = readFileSync(file, 'utf8');
  return css.replace(IMPORT, (_, rel) => inline(resolve(dirname(file), rel), seen));
}

mkdirSync(resolve(root, 'dist'), { recursive: true });
const out = inline(resolve(root, 'src/styles/index.css'));
writeFileSync(resolve(root, 'dist/styles.css'), out);
copyFileSync(resolve(root, 'src/tokens/tokens.json'), resolve(root, 'dist/tokens.json'));
console.log(`styles: dist/styles.css (${(out.length / 1024).toFixed(1)} KB)`);
