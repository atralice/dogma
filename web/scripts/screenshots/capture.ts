import { chromium } from 'playwright';
import { createServer } from 'http';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve } from 'path';
import type { AddressInfo } from 'net';

// Screenshots of the local preview pages (web/.preview, written by `npm run preview:map`) into docs/screenshots.
const webDir = resolve(__dirname, '..', '..');
const root = join(webDir, '.preview');
const outDir = process.env.OUTPUT_DIR || join(webDir, '..', 'docs/screenshots');

async function main() {
  const server = createServer((req, res) => {
    let path = join(root, decodeURIComponent((req.url ?? '/').split('?')[0]));
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!path.startsWith(root) || !existsSync(path)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': path.endsWith('.js') ? 'text/javascript' : 'text/html' }).end(readFileSync(path));
  });
  await new Promise<void>(done => server.listen(0, done));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;

  const [owner] = readdirSync(join(root, 'r'));
  const [repo] = readdirSync(join(root, 'r', owner));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1024 }, colorScheme: 'dark' });
  mkdirSync(outDir, { recursive: true });
  for (const name of ['product', 'map', 'decisions', 'tickets', 'control']) {
    await page.goto(`${base}/r/${owner}/${repo}/${name === 'product' ? '' : `${name}/`}`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: join(outDir, `${repo}-${name}.png`), fullPage: true });
    console.log(`${repo}-${name}.png`);
  }
  await browser.close();
  server.close();
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
