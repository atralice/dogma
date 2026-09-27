import { chromium } from 'playwright';
import { copyFileSync } from 'fs';
import { join } from 'path';

const outDir = '/workspace/docs/screenshots';
const artifactsDir = '/opt/cursor/artifacts';

async function captureImplementation() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 1024 },
    colorScheme: 'dark',
  });
  const page = await context.newPage();

  // Navigate to the harness-rendered implementation page
  await page.goto(`file:///workspace/web/.screenshots/html-extra/implementation.html`);
  await page.screenshot({ path: join(outDir, 'implementation.png'), fullPage: true });
  copyFileSync(join(outDir, 'implementation.png'), join(artifactsDir, 'implementation.png'));
  console.log('Captured implementation.png');

  // Navigate to the harness-rendered control page
  await page.goto(`file:///workspace/web/.screenshots/html-extra/control.html`);
  await page.screenshot({ path: join(outDir, 'control.png'), fullPage: true });
  copyFileSync(join(outDir, 'control.png'), join(artifactsDir, 'control.png'));
  console.log('Captured control.png');

  await browser.close();
}

captureImplementation().catch(console.error);
