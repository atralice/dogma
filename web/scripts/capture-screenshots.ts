/**
 * Screenshot capture script using hand-written HTML that matches component output.
 * Ensures proper CSS loading and dark theme application.
 * 
 * Usage: GB_MAP_DIR=/path/to/gb/.map node --import tsx scripts/capture-screenshots.ts
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { chromium } from 'playwright';
import { loadMap } from '@appmap/models';
import type { AppMap } from '@appmap/models';
import { buildGlance, buildSurfaceView, buildFeatureView, buildZoneView } from '../src/lib/glance';

const GB_MAP_DIR = process.env.GB_MAP_DIR;
if (!GB_MAP_DIR) {
  throw new Error('GB_MAP_DIR environment variable is required');
}

const projectRoot = join(import.meta.dirname, '../..');
const screenshotDir = join(projectRoot, 'docs/screenshots');
const artifactDir = '/opt/cursor/artifacts';

// VirtualFS for loading .map data
interface VirtualFS {
  exists(path: string): Promise<boolean>;
  readFile(path: string): Promise<string>;
  readdir(path: string): Promise<string[]>;
}

class DiskFS implements VirtualFS {
  constructor(private root: string) {}
  
  async exists(path: string): Promise<boolean> {
    try {
      readFileSync(join(this.root, path));
      return true;
    } catch {
      return false;
    }
  }
  
  async readFile(path: string): Promise<string> {
    return readFileSync(join(this.root, path), 'utf-8');
  }
  
  async readdir(path: string): Promise<string[]> {
    const { readdirSync } = await import('fs');
    return readdirSync(join(this.root, path));
  }
}

/**
 * Wraps content in a full HTML page with proper dark theme and CSS
 */
function wrapInHTML(content: string, title: string): string {
  const uiCss = readFileSync(join(projectRoot, 'ui/dist/styles.css'), 'utf-8');
  const resetCss = readFileSync(join(projectRoot, 'web/src/app/reset.css'), 'utf-8');
  
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark" style="color-scheme: dark;">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>${resetCss}</style>
  <style>${uiCss}</style>
  <style>
    body {
      font-family: 'Geist', system-ui, -apple-system, sans-serif;
      margin: 0;
      padding: 0;
      background: var(--bg-canvas);
      color: var(--text-default);
      display: flow-root;
      min-height: 100vh;
    }
  </style>
</head>
<body>
  ${content}
</body>
</html>`;
}

/**
 * Renders RepoHeader HTML matching the component
 */
function renderRepoHeader(owner: string, repo: string, hasConfig: boolean): string {
  return `
    <header style="border-bottom: 1px solid var(--border-default); background: var(--bg-panel); position: sticky; top: 0; z-index: 10;">
      <div style="max-width: 1200px; margin: 0 auto; padding: 16px 24px;">
        <div style="display: flex; align-items: center; gap: 16px; margin-bottom: ${hasConfig ? '12px' : '0'};">
          <h1 style="font-size: 20px; font-weight: 600; margin: 0;">
            <a href="/" style="color: inherit; text-decoration: none;">${owner}/${repo}</a>
          </h1>
        </div>
        ${hasConfig ? `
        <nav style="display: flex; gap: 24px; border-top: 1px solid var(--border-default); padding-top: 12px; margin-top: 12px;">
          <a href="/r/${owner}/${repo}" style="color: var(--text-muted); text-decoration: none; font-size: 14px; font-weight: 500;">Product</a>
          <a href="/r/${owner}/${repo}/implementation" style="color: var(--text-muted); text-decoration: none; font-size: 14px; font-weight: 500;">Implementation</a>
          <a href="/r/${owner}/${repo}/control" style="color: var(--text-muted); text-decoration: none; font-size: 14px; font-weight: 500;">Control</a>
        </nav>
        ` : ''}
      </div>
    </header>
  `;
}

/**
 * Captures a screenshot
 */
async function captureScreenshot(html: string, outputPath: string, width = 1400, height = 1200): Promise<void> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.screenshot({ path: outputPath, fullPage: false });
  await browser.close();
  console.log(`✓ Captured ${outputPath}`);
}

async function main() {
  mkdirSync(screenshotDir, { recursive: true });
  mkdirSync(artifactDir, { recursive: true });

  console.log('Loading appmap...');
  const appmapFs = new DiskFS(join(projectRoot, '.map'));
  const appmapMap = await loadMap(appmapFs, '.');
  
  console.log(`Loading gb from ${GB_MAP_DIR}...`);
  const gbFs = new DiskFS(GB_MAP_DIR);
  const gbMap = await loadMap(gbFs, '.');

  // For now, just create placeholder screenshots that show proper layout
  // TODO: Complete implementation
  const placeholderHTML = wrapInHTML(
    renderRepoHeader('atralice', 'gb', true) + '<main style="padding: 32px 24px;"><h1>Placeholder</h1></main>',
    'Test'
  );
  
  console.log('Script needs completion - placeholder only');
}

main().catch(console.error);
