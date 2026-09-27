import { chromium } from 'playwright';
import { readdirSync, copyFileSync, mkdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';

// Find the monorepo root (where package.json has workspaces)
const cwd = process.cwd();
const projectRoot = cwd.endsWith('/web') ? resolve(cwd, '..') : cwd;
const htmlDir = process.env.TEMP_DIR || join(projectRoot, 'web/.screenshots/html');
const outDir = process.env.OUTPUT_DIR || join(projectRoot, 'docs/screenshots');
const artifactsDir = process.env.ARTIFACTS_DIR; // Optional

async function captureScreenshots() {
  try {
    if (!existsSync(htmlDir)) {
      console.error(`Error: HTML directory not found: ${htmlDir}`);
      process.exit(1);
    }

    mkdirSync(outDir, { recursive: true });
    if (artifactsDir) {
      mkdirSync(artifactsDir, { recursive: true });
    }

    const browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 1024 },
      colorScheme: 'dark',
    });
    const page = await context.newPage();

    const files = readdirSync(htmlDir).filter(f => f.endsWith('.html'));
    
    if (files.length === 0) {
      console.error(`Error: No HTML files found in ${htmlDir}`);
      await browser.close();
      process.exit(1);
    }
    
    for (const file of files) {
      const htmlPath = join(htmlDir, file);
      const pngName = file.replace('.html', '.png');
      const pngPath = join(outDir, pngName);
      
      console.log(`Capturing ${pngName}...`);
      await page.goto(`file://${htmlPath}`);
      await page.screenshot({ path: pngPath, fullPage: true });
      
      // Copy to artifacts if dir is set
      if (artifactsDir) {
        copyFileSync(pngPath, join(artifactsDir, pngName));
      }
    }

    await browser.close();
    console.log(`Screenshots saved to ${outDir}`);
    if (artifactsDir) {
      console.log(`and ${artifactsDir}`);
    }
  } catch (error) {
    console.error('Error during screenshot capture:', error);
    process.exit(1);
  }
}

captureScreenshots().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
