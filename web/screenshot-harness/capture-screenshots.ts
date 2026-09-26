// Screenshot capture script for before/after comparison
// Run with: npx tsx web/screenshot-harness/capture-screenshots.ts [before|after]
import { chromium } from 'playwright';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync } from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const screenshotsDir = join(__dirname, '..', '..', 'screenshots');

async function captureScreenshots(variant: 'before' | 'after') {
  const outputDir = join(screenshotsDir, variant);
  mkdirSync(outputDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 }
  });
  const page = await context.newPage();

  const screens = [
    { name: 'signin', file: 'render-signin.html', fullPage: false },
    { name: 'repo-list', file: 'render-repo-list.html', fullPage: true },
    { name: 'map-view-product', file: 'render-map-view.html', fullPage: true },
    { name: 'feature-pack', file: 'render-feature-pack.html', fullPage: true },
    { name: 'empty-state', file: 'render-empty-state.html', fullPage: true }
  ];

  for (const screen of screens) {
    const htmlPath = `file://${join(__dirname, screen.file)}`;
    console.log(`Capturing ${variant}/${screen.name}...`);
    await page.goto(htmlPath, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await page.screenshot({
      path: join(outputDir, `${screen.name}.png`),
      fullPage: screen.fullPage
    });
  }

  await browser.close();
  console.log(`✓ ${variant} screenshots saved to ${outputDir}`);
}

const variant = process.argv[2] as 'before' | 'after';
if (variant !== 'before' && variant !== 'after') {
  console.error('Usage: npx tsx web/screenshot-harness/capture-screenshots.ts [before|after]');
  process.exit(1);
}

captureScreenshots(variant).catch((err) => {
  console.error('Screenshot capture failed:', err);
  process.exit(1);
});
