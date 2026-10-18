import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { servePreview } from '../preview/serve';

// Screenshots of the local preview pages (web/.preview, written by `npm run preview:map`) into docs/screenshots.
const webDir = resolve(__dirname, '..', '..');
const outDir = process.env.OUTPUT_DIR || join(webDir, '..', 'docs/screenshots');

async function main() {
  const { base, owner, repo, server } = await servePreview();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1024 }, colorScheme: 'dark' });
  mkdirSync(outDir, { recursive: true });
  // The home is the map. It opens at a place by address: Decisions, with its one hop lit.
  for (const name of ['map', 'decisions', 'tickets', 'control']) {
    const file = `${repo}-${name}.png`;
    const query = name === 'map' ? '?node=decisions' : name === 'control' ? '?as=stakeholder' : '';
    await page.goto(`${base}/r/${owner}/${repo}/${name === 'map' ? '' : `${name}/`}${query}`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: join(outDir, file), fullPage: true });
    console.log(file);
  }
  await browser.close();
  server.close();
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
