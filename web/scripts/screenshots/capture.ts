import { chromium } from 'playwright';
import { readdirSync, copyFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const htmlDir = '/tmp/screenshots-html';
const outDir = '/workspace/docs/screenshots';
const artifactsDir = '/opt/cursor/artifacts';

async function captureScreenshots() {
  mkdirSync(outDir, { recursive: true });
  mkdirSync(artifactsDir, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 1024 },
    colorScheme: 'dark',
  });
  const page = await context.newPage();

  const files = readdirSync(htmlDir).filter(f => f.endsWith('.html'));
  
  for (const file of files) {
    const htmlPath = join(htmlDir, file);
    const pngName = file.replace('.html', '.png');
    const pngPath = join(outDir, pngName);
    
    console.log(`Capturing ${pngName}...`);
    await page.goto(`file://${htmlPath}`);
    await page.screenshot({ path: pngPath, fullPage: true });
    
    // Copy to artifacts
    copyFileSync(pngPath, join(artifactsDir, pngName));
  }

  await browser.close();
  console.log(`Screenshots saved to ${outDir} and ${artifactsDir}`);
}

captureScreenshots().catch(console.error);
