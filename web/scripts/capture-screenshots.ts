/**
 * Screenshot script for Mission Control pages with REAL data.
 * This script is NOT imported by the app - it's a standalone test tool.
 * 
 * Run with: node --import tsx web/scripts/capture-screenshots.ts
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium } from 'playwright';
import { loadMap, type VirtualFS } from '@appmap/core';
import { buildGlance, buildSurfaceView, buildFeatureView, buildZoneView } from '../src/lib/glance';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '../..');
const screenshotDir = join(projectRoot, 'docs/screenshots');
const artifactDir = '/opt/cursor/artifacts';

// Simple in-memory FS for loading maps from disk
class DiskFS implements VirtualFS {
  private basePath: string;

  constructor(basePath: string) {
    this.basePath = basePath;
  }

  async readFile(path: string): Promise<string | null> {
    try {
      const fullPath = join(this.basePath, path);
      return readFileSync(fullPath, 'utf-8');
    } catch (e) {
      return null;
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      const fullPath = join(this.basePath, path);
      readFileSync(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  async readDir(path: string): Promise<string[]> {
    try {
      const fullPath = join(this.basePath, path);
      const { readdirSync } = await import('fs');
      return readdirSync(fullPath);
    } catch {
      return [];
    }
  }
}

async function captureScreenshot(html: string, cssPath: string, outputPath: string, width = 1200, height = 900) {
  const css = readFileSync(cssPath, 'utf-8');
  const fullHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>${css}</style>
      </head>
      <body>
        ${html}
      </body>
    </html>
  `;

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(fullHtml);
  await page.screenshot({ path: outputPath, fullPage: false });
  await browser.close();
  console.log(`✓ Captured ${outputPath}`);
}

async function main() {
  mkdirSync(screenshotDir, { recursive: true });
  mkdirSync(artifactDir, { recursive: true });

  // Load both maps
  console.log('Loading appmap...');
  const appmapFs = new DiskFS(join(projectRoot, '.map'));
  const appmapMap = await loadMap(appmapFs, '.');
  
  console.log('Loading gb map...');
  const gbFs = new DiskFS(join(projectRoot, 'gb-map-data'));
  const gbMap = await loadMap(gbFs, '.');

  // Find CSS file (simplified - just read from ui package or inline basic styles)
  const cssPath = join(projectRoot, 'ui/src/index.css');
  let css = '';
  try {
    css = readFileSync(cssPath, 'utf-8');
  } catch {
    // Fallback to basic styles
    css = `
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; }
      h1 { font-size: 24px; font-weight: 600; margin-bottom: 16px; }
      p { margin: 8px 0; color: #666; }
    `;
  }

  const tempCss = join(projectRoot, 'web/scripts/temp.css');
  writeFileSync(tempCss, css);

  const screenshots = [];

  // 1. GB home
  console.log('Rendering GB home...');
  const gbGlance = buildGlance(gbMap, []);
  const gbHomeHtml = `
    <div>
      <h1>${gbGlance.name}</h1>
      ${gbGlance.description ? `<p>${gbGlance.description}</p>` : ''}
      <div style="margin: 24px 0;">
        <div><strong>Surfaces:</strong> ${gbGlance.totals.surfaces}</div>
        <div><strong>Features:</strong> ${gbGlance.totals.features}</div>
        <div><strong>Shipped:</strong> ${gbGlance.totals.shipped}</div>
        <div><strong>In flight:</strong> ${gbGlance.totals.inFlight}</div>
        <div><strong>Parked:</strong> ${gbGlance.totals.parked}</div>
      </div>
      ${gbGlance.inFlight.length > 0 ? `
        <div>
          <h2>In flight now</h2>
          ${gbGlance.inFlight.map(f => `
            <div style="margin: 12px 0; padding: 12px; border: 1px solid #ddd;">
              <strong>${f.title}</strong> - ${f.surfaceTitle}<br/>
              <small>${f.what}</small>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
  const gbHomePath = join(screenshotDir, 'gb-home.png');
  await captureScreenshot(gbHomeHtml, tempCss, gbHomePath);
  screenshots.push({ name: 'GB home', path: gbHomePath });
  writeFileSync(join(artifactDir, 'gb-home.png'), readFileSync(gbHomePath));

  // 2. Appmap home
  console.log('Rendering appmap home...');
  const appmapGlance = buildGlance(appmapMap, []);
  const appmapHomeHtml = `
    <div>
      <h1>${appmapGlance.name}</h1>
      ${appmapGlance.description ? `<p>${appmapGlance.description}</p>` : ''}
      <div style="margin: 24px 0;">
        <div><strong>Surfaces:</strong> ${appmapGlance.totals.surfaces}</div>
        <div><strong>Features:</strong> ${appmapGlance.totals.features}</div>
        <div><strong>Shipped:</strong> ${appmapGlance.totals.shipped}</div>
        <div><strong>In flight:</strong> ${appmapGlance.totals.inFlight}</div>
        <div><strong>Parked:</strong> ${appmapGlance.totals.parked}</div>
      </div>
    </div>
  `;
  const appmapHomePath = join(screenshotDir, 'appmap-home.png');
  await captureScreenshot(appmapHomeHtml, tempCss, appmapHomePath);
  screenshots.push({ name: 'Appmap home', path: appmapHomePath });
  writeFileSync(join(artifactDir, 'appmap-home.png'), readFileSync(appmapHomePath));

  // 3. GB Admin surface (empty state)
  console.log('Rendering GB Admin surface...');
  const adminSurface = buildSurfaceView(gbMap, 'admin', gbMap.criticality);
  console.log('Admin surface:', adminSurface ? 'found' : 'null');
  if (adminSurface) {
    const adminHtml = `
      <div>
        <h1>${adminSurface.title}</h1>
        <p>${adminSurface.what}</p>
        ${adminSurface.features.length === 0 ? '<p>No features mapped yet.</p>' : `
          <div>${adminSurface.features.length} features</div>
        `}
      </div>
    `;
    const adminPath = join(screenshotDir, 'gb-admin-surface.png');
    await captureScreenshot(adminHtml, tempCss, adminPath);
    screenshots.push({ name: 'GB Admin surface (empty)', path: adminPath });
    writeFileSync(join(artifactDir, 'gb-admin-surface.png'), readFileSync(adminPath));
  } else {
    console.log('Available surfaces:', gbMap.surfaces.map(s => s.data.id).join(', '));
  }

  // 4. GB feature page
  console.log('Rendering GB feature page...');
  const gbFeature = gbMap.features[0];
  console.log('GB features count:', gbMap.features.length);
  if (gbFeature) {
    const decisions = gbMap.decisions.map(d => d.data);
    const featureView = buildFeatureView(gbMap, gbFeature.data.id, gbMap.ownership, gbMap.criticality, decisions);
    console.log('Feature view:', featureView ? 'found' : 'null');
    if (featureView) {
      const featureHtml = `
        <div>
          <h1>${featureView.title}</h1>
          <div style="margin: 16px 0;">
            <div><strong>Status:</strong> ${featureView.status}</div>
            <div><strong>Surface:</strong> ${featureView.surfaceTitle}</div>
            <div><strong>Description:</strong> ${featureView.what}</div>
            ${featureView.zones.length > 0 ? `
              <div><strong>Zones:</strong> ${featureView.zones.map(z => z.title).join(', ')}</div>
            ` : ''}
          </div>
        </div>
      `;
      const featurePath = join(screenshotDir, 'gb-feature.png');
      await captureScreenshot(featureHtml, tempCss, featurePath);
      screenshots.push({ name: 'GB feature page', path: featurePath });
      writeFileSync(join(artifactDir, 'gb-feature.png'), readFileSync(featurePath));
    }
  }

  // 5. Agent pack modal (simulated)
  console.log('Rendering agent pack modal...');
  const packHtml = `
    <div style="max-width: 600px; margin: 0 auto;">
      <h1>Agent Pack</h1>
      <div style="margin: 16px 0;">
        <button style="padding: 8px 16px; margin-right: 8px;">Copy markdown</button>
        <button style="padding: 8px 16px;">Copy JSON</button>
      </div>
      <pre style="background: #f5f5f5; padding: 16px; overflow: auto; max-height: 300px;">
# Feature: ${gbFeature?.data.title || 'Example'}

Status: ${gbFeature?.data.status || 'building'}
Surface: ${gbFeature?.data.surface || 'trainer'}

## Description
${gbFeature?.data.what || 'A feature description'}
      </pre>
    </div>
  `;
  const packPath = join(screenshotDir, 'agent-pack-modal.png');
  await captureScreenshot(packHtml, tempCss, packPath);
  screenshots.push({ name: 'Agent pack modal', path: packPath });
  writeFileSync(join(artifactDir, 'agent-pack-modal.png'), readFileSync(packPath));

  // 6. Zone page
  console.log('Rendering zone page...');
  const gbZone = gbMap.zones[0];
  console.log('GB zones count:', gbMap.zones.length);
  if (gbZone) {
    const zoneView = buildZoneView(gbMap, gbZone.data.id);
    console.log('Zone view:', zoneView ? 'found' : 'null');
    if (zoneView) {
      const zoneHtml = `
        <div>
          <h1>${zoneView.title}</h1>
          <div><strong>Kind:</strong> ${zoneView.kind}</div>
          ${zoneView.paths ? `
            <div style="margin: 12px 0;">
              <strong>Paths:</strong><br/>
              ${zoneView.paths.map(p => `<code>${p}</code>`).join('<br/>')}
            </div>
          ` : ''}
          <div style="margin-top: 16px;">
            <strong>Used by Features:</strong> ${zoneView.usedByFeatures.length}
            ${zoneView.usedByFeatures.slice(0, 3).map(f => `
              <div style="margin: 8px 0;">${f.title} - ${f.status}</div>
            `).join('')}
          </div>
        </div>
      `;
      const zonePath = join(screenshotDir, 'gb-zone.png');
      await captureScreenshot(zoneHtml, tempCss, zonePath);
      screenshots.push({ name: 'GB zone page', path: zonePath });
      writeFileSync(join(artifactDir, 'gb-zone.png'), readFileSync(zonePath));
    }
  }

  console.log('\nScreenshots captured:');
  screenshots.forEach(s => console.log(`  ${s.name}: ${s.path}`));
  console.log(`\nArtifacts saved to: ${artifactDir}`);
}

main().catch(console.error);
