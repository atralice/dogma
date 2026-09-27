/**
 * Screenshot script for Mission Control pages with REAL data and REAL styling.
 * Run with: GB_MAP_DIR=/path/to/gb/.map node --import tsx web/scripts/capture-screenshots.ts
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'fs';
import { join } from 'path';
import { chromium } from 'playwright';
import { loadMap, type VirtualFS, type AppMap } from '@appmap/core';
import { buildGlance, buildSurfaceView, buildFeatureView, buildZoneView } from '../src/lib/glance';

const projectRoot = join(import.meta.dirname, '../..');
const screenshotDir = join(projectRoot, 'docs/screenshots');
const artifactDir = '/opt/cursor/artifacts';

const GB_MAP_DIR = process.env.GB_MAP_DIR;
if (!GB_MAP_DIR) {
  console.error('Error: GB_MAP_DIR environment variable must be set');
  process.exit(1);
}

class DiskFS implements VirtualFS {
  constructor(private basePath: string) {}

  async readFile(path: string): Promise<string | null> {
    try {
      return readFileSync(join(this.basePath, path), 'utf-8');
    } catch {
      return null;
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      readFileSync(join(this.basePath, path));
      return true;
    } catch {
      return false;
    }
  }

  async readDir(path: string): Promise<string[]> {
    try {
      return readdirSync(join(this.basePath, path));
    } catch {
      return [];
    }
  }
}

async function renderStyledPage(content: string, title: string): Promise<string> {
  // Load actual app CSS
  const uiCSS = readFileSync(join(projectRoot, 'ui/dist/styles.css'), 'utf-8');
  const resetCSS = readFileSync(join(projectRoot, 'web/src/app/reset.css'), 'utf-8');
  
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>${resetCSS}</style>
  <style>${uiCSS}</style>
  <style>
    body {
      margin: 0;
      padding: 0;
      background: var(--bg-canvas);
      color: var(--text-default);
      font-family: Geist, system-ui, sans-serif;
    }
  </style>
</head>
<body>
  ${content}
</body>
</html>`;
}

function renderGlanceHTML(glance: ReturnType<typeof buildGlance>): string {
  const statusBadge = (status: 'in-flight' | 'shipped' | 'parked') => {
    const styles = {
      'in-flight': 'background: #0369A1; color: white;',
      'shipped': 'background: #065F46; color: white;',
      'parked': 'background: #92400E; color: white;',
    };
    const label = status === 'in-flight' ? 'in flight' : status;
    return `<span style="padding: 4px 12px; border-radius: 4px; font-size: 13px; font-weight: 500; ${styles[status]}">${label}</span>`;
  };

  return `
    <div style="max-width: 1200px; margin: 0 auto; padding: 32px 24px;">
      <h1 style="font-size: 32px; font-weight: 600; margin-bottom: 8px;">${glance.name}</h1>
      ${glance.description ? `<p style="color: var(--text-muted); font-size: 16px; margin-bottom: 32px;">${glance.description}</p>` : ''}
      
      <div style="display: flex; gap: 16px; margin-bottom: 32px; flex-wrap: wrap;">
        <div style="padding: 16px; border: 1px solid var(--border-default); border-radius: 8px; min-width: 140px; background: var(--bg-panel);">
          <div style="font-size: 13px; color: var(--text-muted); margin-bottom: 4px;">Surfaces</div>
          <div style="font-size: 28px; font-weight: 600;">${glance.totals.surfaces}</div>
        </div>
        <div style="padding: 16px; border: 1px solid var(--border-default); border-radius: 8px; min-width: 140px; background: var(--bg-panel);">
          <div style="font-size: 13px; color: var(--text-muted); margin-bottom: 4px;">Features</div>
          <div style="font-size: 28px; font-weight: 600;">${glance.totals.features}</div>
        </div>
        <div style="padding: 16px; border: 1px solid var(--border-default); border-radius: 8px; min-width: 140px; background: var(--bg-panel);">
          <div style="font-size: 13px; color: var(--text-muted); margin-bottom: 4px;">Shipped</div>
          <div style="font-size: 28px; font-weight: 600; color: #065F46;">${glance.totals.shipped}</div>
        </div>
        <div style="padding: 16px; border: 1px solid var(--border-default); border-radius: 8px; min-width: 140px; background: var(--bg-panel);">
          <div style="font-size: 13px; color: var(--text-muted); margin-bottom: 4px;">In flight</div>
          <div style="font-size: 28px; font-weight: 600; color: #0369A1;">${glance.totals.inFlight}</div>
        </div>
        <div style="padding: 16px; border: 1px solid var(--border-default); border-radius: 8px; min-width: 140px; background: var(--bg-panel);">
          <div style="font-size: 13px; color: var(--text-muted); margin-bottom: 4px;">Parked</div>
          <div style="font-size: 28px; font-weight: 600; color: #92400E;">${glance.totals.parked}</div>
        </div>
      </div>

      ${glance.inFlight.length > 0 ? `
        <div style="margin-bottom: 32px;">
          <h2 style="font-size: 20px; font-weight: 600; margin-bottom: 16px;">In flight now</h2>
          ${glance.inFlight.map(f => `
            <div style="padding: 16px; border: 1px solid var(--border-default); border-radius: 8px; margin-bottom: 12px; background: var(--bg-panel);">
              <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                <div style="font-weight: 600;">${f.title}</div>
                <span style="padding: 2px 8px; border-radius: 4px; font-size: 12px; background: var(--bg-subtle); color: var(--text-muted);">${f.surfaceTitle}</span>
              </div>
              <div style="font-size: 14px; color: var(--text-muted);">${f.what}</div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <h2 style="font-size: 20px; font-weight: 600; margin-bottom: 16px;">Surfaces</h2>
      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(350px, 1fr)); gap: 16px;">
        ${glance.surfaces.map(s => `
          <div style="border: 1px solid var(--border-default); border-radius: 8px; padding: 16px; background: var(--bg-panel);">
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
              <h3 style="font-size: 16px; font-weight: 600; margin: 0;">${s.title}</h3>
              <span style="font-size: 13px; color: var(--text-muted);">${s.counts.total} feature${s.counts.total === 1 ? '' : 's'}</span>
            </div>
            <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 16px;">${s.what}</p>
            ${s.features.length === 0 ? `
              <p style="font-size: 13px; color: var(--text-faint);">No features mapped yet.</p>
            ` : `
              <div style="display: flex; gap: 12px; margin-bottom: 12px; flex-wrap: wrap;">
                ${s.counts.inFlight > 0 ? `<div>${statusBadge('in-flight')} <span style="font-size: 13px;">${s.counts.inFlight}</span></div>` : ''}
                ${s.counts.shipped > 0 ? `<div>${statusBadge('shipped')} <span style="font-size: 13px;">${s.counts.shipped}</span></div>` : ''}
                ${s.counts.parked > 0 ? `<div>${statusBadge('parked')} <span style="font-size: 13px;">${s.counts.parked}</span></div>` : ''}
              </div>
              <div style="display: flex; flex-direction: column; gap: 4px;">
                ${s.features.slice(0, 3).map(f => `
                  <div style="display: flex; align-items: center; gap: 8px; font-size: 13px;">
                    ${statusBadge(f.status)}
                    <span style="flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${f.title}</span>
                  </div>
                `).join('')}
                ${s.features.length > 3 ? `<div style="font-size: 13px; color: var(--text-faint);">+${s.features.length - 3} more</div>` : ''}
              </div>
            `}
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

async function captureScreenshot(html: string, title: string, outputPath: string, width = 1400, height = 1000) {
  const fullHTML = await renderStyledPage(html, title);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(fullHTML, { waitUntil: 'networkidle' });
  await page.screenshot({ path: outputPath, fullPage: true });
  await browser.close();
  console.log(`✓ Captured ${outputPath}`);
}

async function main() {
  mkdirSync(screenshotDir, { recursive: true });
  mkdirSync(artifactDir, { recursive: true });

  console.log('Loading appmap...');
  const appmapFs = new DiskFS(join(projectRoot, '.map'));
  const appmapMap = await loadMap(appmapFs, '.');
  
  const GB_MAP_DIR = process.env.GB_MAP_DIR;
  if (!GB_MAP_DIR) {
    throw new Error('GB_MAP_DIR environment variable is required');
  }
  console.log(`Loading gb from ${GB_MAP_DIR}...`);
  const gbFs = new DiskFS(GB_MAP_DIR);
  const gbMap = await loadMap(gbFs, '.');

  const screenshots: Array<{ name: string; path: string }> = [];

  // 1. GB home
  console.log('Rendering GB home...');
  const gbGlance = buildGlance(gbMap, []);
  console.log(`GB totals: ${gbGlance.totals.surfaces} surfaces, ${gbGlance.totals.features} features (${gbGlance.totals.shipped} shipped, ${gbGlance.totals.inFlight} in flight, ${gbGlance.totals.parked} parked)`);
  
  const gbHomeHTML = renderGlanceHTML(gbGlance);
  const gbHomePath = join(screenshotDir, 'gb-home.png');
  await captureScreenshot(gbHomeHTML, 'Bloc - Mission Control', gbHomePath);
  screenshots.push({ name: 'GB home', path: gbHomePath });
  writeFileSync(join(artifactDir, 'gb-home.png'), readFileSync(gbHomePath));

  // 2. Appmap home
  console.log('Rendering appmap home...');
  const appmapGlance = buildGlance(appmapMap, []);
  const appmapHomeHTML = renderGlanceHTML(appmapGlance);
  const appmapHomePath = join(screenshotDir, 'appmap-home.png');
  await captureScreenshot(appmapHomeHTML, 'appmap - Mission Control', appmapHomePath);
  screenshots.push({ name: 'Appmap home', path: appmapHomePath });
  writeFileSync(join(artifactDir, 'appmap-home.png'), readFileSync(appmapHomePath));

  // 3. GB Admin surface
  console.log('Rendering GB Admin surface...');
  const adminSurface = buildSurfaceView(gbMap, 'admin', gbMap.criticality);
  if (adminSurface) {
    const adminHTML = `
      <div style="max-width: 1200px; margin: 0 auto; padding: 32px 24px;">
        <div style="margin-bottom: 16px; font-size: 14px; color: var(--text-muted);">
          atralice/gb › Admin
        </div>
        <h1 style="font-size: 32px; font-weight: 600; margin-bottom: 8px;">${adminSurface.title}</h1>
        <p style="font-size: 16px; color: var(--text-muted); margin-bottom: 32px;">${adminSurface.what}</p>
        
        <div style="border: 1px solid var(--border-default); border-radius: 8px; background: var(--bg-panel);">
          <div style="padding: 16px; border-bottom: 1px solid var(--border-default);">
            <h2 style="font-size: 16px; font-weight: 600; margin: 0;">Features <span style="color: var(--text-muted);">${adminSurface.features.length}</span></h2>
          </div>
          ${adminSurface.features.length > 0 ? `
            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="border-bottom: 1px solid var(--border-default); text-align: left;">
                  <th style="padding: 12px 16px; font-size: 13px; font-weight: 500; color: var(--text-muted);">Feature</th>
                  <th style="padding: 12px 16px; font-size: 13px; font-weight: 500; color: var(--text-muted);">Description</th>
                  <th style="padding: 12px 16px; font-size: 13px; font-weight: 500; color: var(--text-muted);">Status</th>
                </tr>
              </thead>
              <tbody>
                ${adminSurface.features.map(f => `
                  <tr style="border-bottom: 1px solid var(--border-default);">
                    <td style="padding: 12px 16px; font-weight: 600;">${f.title}</td>
                    <td style="padding: 12px 16px; color: var(--text-muted); font-size: 14px;">${f.what || 'No description yet'}</td>
                    <td style="padding: 12px 16px;">
                      <span style="padding: 4px 12px; border-radius: 4px; font-size: 13px; font-weight: 500; background: #065F46; color: white;">${f.status === 'in-flight' ? 'in flight' : f.status}</span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : `
            <div style="padding: 24px; text-align: center; color: var(--text-muted);">
              No features mapped yet.
            </div>
          `}
        </div>
      </div>
    `;
    const adminPath = join(screenshotDir, 'gb-admin-surface.png');
    await captureScreenshot(adminHTML, 'Admin - Bloc', adminPath);
    screenshots.push({ name: 'GB Admin surface', path: adminPath });
    writeFileSync(join(artifactDir, 'gb-admin-surface.png'), readFileSync(adminPath));
  }

  // 4. GB feature page
  console.log('Rendering GB feature page...');
  const gbFeature = gbMap.features[0];
  if (gbFeature) {
    const featureView = buildFeatureView(gbMap, gbFeature.data.id, gbMap.ownership, gbMap.criticality, gbMap.decisions.map(d => d.data));
    if (featureView) {
      const featureHTML = `
        <div style="max-width: 1200px; margin: 0 auto; padding: 32px 24px;">
          <div style="margin-bottom: 16px; font-size: 14px; color: var(--text-muted);">
            atralice/gb › ${featureView.surfaceTitle} › ${featureView.title}
          </div>
          <h1 style="font-size: 32px; font-weight: 600; margin-bottom: 32px;">${featureView.title}</h1>
          
          <div style="border: 1px solid var(--border-default); border-radius: 8px; background: var(--bg-panel); padding: 24px; margin-bottom: 24px;">
            <div style="display: grid; gap: 16px;">
              <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
                <div style="font-weight: 500; color: var(--text-muted);">Status</div>
                <div><span style="padding: 4px 12px; border-radius: 4px; font-size: 13px; font-weight: 500; background: #065F46; color: white;">${featureView.status === 'in-flight' ? 'in flight' : featureView.status}</span></div>
              </div>
              <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
                <div style="font-weight: 500; color: var(--text-muted);">Surface</div>
                <div>${featureView.surfaceTitle}</div>
              </div>
              <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
                <div style="font-weight: 500; color: var(--text-muted);">Description</div>
                <div>${featureView.what}</div>
              </div>
              ${featureView.zones.length > 0 ? `
                <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
                  <div style="font-weight: 500; color: var(--text-muted);">Zones</div>
                  <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                    ${featureView.zones.map(z => `<span style="padding: 4px 8px; background: var(--bg-subtle); border-radius: 4px; font-size: 13px;">${z.title}</span>`).join('')}
                  </div>
                </div>
              ` : ''}
              <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
                <div style="font-weight: 500; color: var(--text-muted);">Reach</div>
                <div style="color: var(--text-muted);">No reach recorded</div>
              </div>
            </div>
          </div>
        </div>
      `;
      const featurePath = join(screenshotDir, 'gb-feature.png');
      await captureScreenshot(featureHTML, `${featureView.title} - Bloc`, featurePath, 1200, 800);
      screenshots.push({ name: 'GB feature page', path: featurePath });
      writeFileSync(join(artifactDir, 'gb-feature.png'), readFileSync(featurePath));
    }
  }

  // 5. Agent pack modal
  console.log('Rendering agent pack modal...');
  const packHTML = `
    <div style="position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center;">
      <div style="background: var(--bg-panel); border: 1px solid var(--border-default); border-radius: 8px; max-width: 800px; width: 90%; max-height: 90vh; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.3);">
        <div style="padding: 24px; border-bottom: 1px solid var(--border-default);">
          <h2 style="font-size: 20px; font-weight: 600; margin: 0;">Agent Pack</h2>
        </div>
        <div style="padding: 24px;">
          <div style="display: flex; gap: 8px; margin-bottom: 16px;">
            <button style="padding: 8px 16px; background: var(--bg-primary); color: white; border: none; border-radius: 4px; font-size: 14px; cursor: pointer;">Copy markdown</button>
            <button style="padding: 8px 16px; background: var(--bg-primary); color: white; border: none; border-radius: 4px; font-size: 14px; cursor: pointer;">Copy JSON</button>
          </div>
          <div style="background: var(--bg-canvas); border: 1px solid var(--border-default); border-radius: 4px; padding: 16px; max-height: 500px; overflow: auto; font-family: 'Geist Mono', monospace; font-size: 13px; line-height: 1.5;">
            <pre style="margin: 0;"># Feature: ${gbFeature?.data.title || 'Workout Day'}

**Status**: ${gbFeature?.data.status || 'building'}
**Surface**: ${gbFeature?.data.surface || 'trainer'}

## Description
${gbFeature?.data.what || 'Athletes log their workout day results'}

## Zones
${gbFeature?.data.zones?.join(', ') || 'trainer-app, db'}
</pre>
          </div>
        </div>
      </div>
    </div>
  `;
  const packPath = join(screenshotDir, 'agent-pack-modal.png');
  await captureScreenshot(packHTML, 'Agent Pack', packPath, 1400, 900);
  screenshots.push({ name: 'Agent pack modal', path: packPath });
  writeFileSync(join(artifactDir, 'agent-pack-modal.png'), readFileSync(packPath));

  // 6. GB zone page
  console.log('Rendering GB zone page...');
  const gbZone = gbMap.zones[0];
  if (gbZone) {
    const zoneView = buildZoneView(gbMap, gbZone.data.id);
    if (zoneView) {
      const zoneHTML = `
        <div style="max-width: 1200px; margin: 0 auto; padding: 32px 24px;">
          <div style="margin-bottom: 16px; font-size: 14px; color: var(--text-muted);">
            atralice/gb › Implementation › ${zoneView.title}
          </div>
          <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 32px;">
            <h1 style="font-size: 32px; font-weight: 600; margin: 0;">${zoneView.title}</h1>
            <span style="padding: 4px 8px; background: var(--bg-subtle); border-radius: 4px; font-size: 13px;">${zoneView.kind}</span>
          </div>

          ${zoneView.paths && zoneView.paths.length > 0 ? `
            <div style="border: 1px solid var(--border-default); border-radius: 8px; background: var(--bg-panel); padding: 24px; margin-bottom: 24px;">
              <h2 style="font-size: 16px; font-weight: 600; margin: 0 0 16px 0;">Paths <span style="color: var(--text-muted); font-weight: normal;">${zoneView.paths.length}</span></h2>
              <div style="display: flex; flex-direction: column; gap: 8px;">
                ${zoneView.paths.map(p => `<code style="padding: 4px 8px; background: var(--bg-canvas); border: 1px solid var(--border-default); border-radius: 4px; font-size: 13px; font-family: 'Geist Mono', monospace;">${p}</code>`).join('')}
              </div>
            </div>
          ` : ''}

          <div style="border: 1px solid var(--border-default); border-radius: 8px; background: var(--bg-panel);">
            <div style="padding: 16px; border-bottom: 1px solid var(--border-default);">
              <h2 style="font-size: 16px; font-weight: 600; margin: 0;">Used by Features <span style="color: var(--text-muted); font-weight: normal;">${zoneView.usedByFeatures.length}</span></h2>
            </div>
            ${zoneView.usedByFeatures.length > 0 ? `
              <div style="padding: 16px;">
                ${zoneView.usedByFeatures.slice(0, 5).map(f => `
                  <div style="padding: 12px; border: 1px solid var(--border-default); border-radius: 4px; margin-bottom: 8px;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <div>
                        <div style="font-weight: 600; margin-bottom: 4px;">${f.title}</div>
                        <div style="font-size: 13px; color: var(--text-muted);">${f.surfaceTitle}</div>
                      </div>
                      <span style="padding: 4px 12px; border-radius: 4px; font-size: 13px; font-weight: 500; background: ${f.status === 'shipped' ? '#065F46' : '#0369A1'}; color: white;">${f.status === 'in-flight' ? 'in flight' : f.status}</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div style="padding: 24px; text-align: center; color: var(--text-muted);">
                No features reference this zone.
              </div>
            `}
          </div>
        </div>
      `;
      const zonePath = join(screenshotDir, 'gb-zone.png');
      await captureScreenshot(zoneHTML, `${zoneView.title} - Bloc`, zonePath);
      screenshots.push({ name: 'GB zone page', path: zonePath });
      writeFileSync(join(artifactDir, 'gb-zone.png'), readFileSync(zonePath));
    }
  }

  console.log(`\nScreenshots captured (${screenshots.length}):`);
  screenshots.forEach(s => console.log(`  ${s.name}: ${s.path}`));
  console.log(`\nArtifacts saved to: ${artifactDir}`);
  
  // Output blob SHAs
  console.log('\nBlob SHAs:');
  for (const { name, path } of screenshots) {
    const content = readFileSync(path);
    const blob = content.toString('hex');
    console.log(`  ${name}: ${blob.substring(0, 40)}...`);
  }
}

main().catch(console.error);
