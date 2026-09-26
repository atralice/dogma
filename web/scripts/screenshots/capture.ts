#!/usr/bin/env tsx
import { chromium } from '@playwright/test';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '../../..');

interface CaptureOptions {
  component: React.ReactElement;
  filename: string;
  outputDir: string;
  stylesheets: string[];
  width?: number;
  height?: number;
}

async function captureScreenshot(options: CaptureOptions) {
  const { component, filename, outputDir, stylesheets, width = 1280, height = 800 } = options;

  // Render component to static markup
  const markup = renderToStaticMarkup(component);

  // Create HTML document
  const stylesheetLinks = stylesheets.map(href => `<link rel="stylesheet" href="${href}">`).join('\n    ');
  
  const html = `<!DOCTYPE html>
<html data-theme="dark">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${filename}</title>
    ${stylesheetLinks}
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { background: #13161a; color: #e8eaed; font-family: system-ui, -apple-system, sans-serif; }
    </style>
  </head>
  <body>
    ${markup}
  </body>
</html>`;

  // Write HTML to temp file
  const tempHtmlPath = join(outputDir, `${filename}.html`);
  mkdirSync(dirname(tempHtmlPath), { recursive: true });
  writeFileSync(tempHtmlPath, html);

  // Launch browser and capture screenshot
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`file://${tempHtmlPath}`);
  
  const screenshotPath = join(outputDir, `${filename}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: false });
  
  await browser.close();
  
  console.log(`✓ Captured ${filename}.png`);
  return screenshotPath;
}

export { captureScreenshot };
export type { CaptureOptions };
