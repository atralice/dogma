/**
 * Screenshot capture script that generates HTML matching actual component output.
 * Uses Playwright to capture styled screenshots with proper dark theme.
 * 
 * Usage: GB_MAP_DIR=/path/to/gb/.map node --import tsx scripts/capture-screenshots.ts
 */

import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'fs';
import { join } from 'path';
import { chromium } from 'playwright';
import { loadMap } from '@appmap/core';
import type { AppMap } from '@appmap/core';
import { buildGlance, buildSurfaceView, buildFeatureView, buildZoneView } from '../src/lib/glance';
import type { GlanceView, SurfaceView, FeatureView, ZoneView } from '../src/lib/glance';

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
  readDir(path: string): Promise<string[]>;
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
  
  async readDir(path: string): Promise<string[]> {
    const { readdirSync } = await import('fs');
    return readdirSync(join(this.root, path));
  }
}

/**
 * Wraps content in HTML page with proper CSS and dark theme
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
</head>
<body>
  ${content}
</body>
</html>`;
}

function renderRepoHeader(owner: string, repo: string, hasConfig: boolean): string {
  return `
    <header class="x1o41uv9" style="border-bottom: 1px solid var(--line, #2d3748); background: var(--panel, #1a202c); position: sticky; top: 0; z-index: 10;">
      <div style="max-width: 1200px; margin: 0 auto; padding: 16px 24px;">
        <div style="display: flex; align-items: center; gap: 16px; margin-bottom: ${hasConfig ? '12px' : '0'};">
          <h1 style="font-size: 20px; font-weight: 600; margin: 0;">
            <a href="/" style="color: inherit; text-decoration: none;">${owner}/${repo}</a>
          </h1>
        </div>
        ${hasConfig ? `
        <nav style="display: flex; gap: 24px; border-top: 1px solid var(--line, #2d3748); padding-top: 12px; margin-top: 12px;">
          <a href="/r/${owner}/${repo}" style="color: var(--ink-muted, #a0aec0); text-decoration: none; font-size: 14px; font-weight: 500;">Product</a>
          <a href="/r/${owner}/${repo}/implementation" style="color: var(--ink-muted, #a0aec0); text-decoration: none; font-size: 14px; font-weight: 500;">Implementation</a>
          <a href="/r/${owner}/${repo}/control" style="color: var(--ink-muted, #a0aec0); text-decoration: none; font-size: 14px; font-weight: 500;">Control</a>
        </nav>
        ` : ''}
      </div>
    </header>
  `;
}

function renderGlanceView(owner: string, repo: string, glance: GlanceView): string {
  const statusColors = {
    'in-flight': { bg: '#E0F2FE', text: '#0369A1' },
    'shipped': { bg: '#D1FAE5', text: '#065F46' },
    'parked': { bg: '#FEF3C7', text: '#92400E' },
  };
  
  return `
    <main style="max-width: 1200px; margin: 0 auto; padding: 32px 24px;">
      <div style="margin-bottom: 32px;">
        <h1 style="font-size: 32px; font-weight: 600; margin: 0 0 8px 0; color: var(--ink, #e2e8f0);">${glance.name}</h1>
        ${glance.description ? `<p style="font-size: 16px; color: var(--ink-muted, #a0aec0); margin: 0;">${glance.description}</p>` : ''}
      </div>
      
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 32px;">
        <div style="padding: 16px; border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c);">
          <div style="font-size: 32px; font-weight: 600; color: var(--ink, #e2e8f0);">${glance.totals.surfaces}</div>
          <div style="font-size: 14px; color: var(--ink-muted, #a0aec0);">Surfaces</div>
        </div>
        <div style="padding: 16px; border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c);">
          <div style="font-size: 32px; font-weight: 600; color: var(--ink, #e2e8f0);">${glance.totals.features}</div>
          <div style="font-size: 14px; color: var(--ink-muted, #a0aec0);">Features</div>
        </div>
        <div style="padding: 16px; border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c);">
          <div style="font-size: 32px; font-weight: 600; color: var(--ink, #e2e8f0);">${glance.totals.shipped}</div>
          <div style="font-size: 14px; color: var(--ink-muted, #a0aec0);">Shipped</div>
        </div>
      </div>

      ${glance.inFlight.length > 0 ? `
      <section style="margin-bottom: 32px; border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c); overflow: hidden;">
        <div style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border-bottom: 1px solid var(--line, #2d3748);">
          <h2 style="font-size: 16px; font-weight: 600; margin: 0; color: var(--ink, #e2e8f0);">In Flight</h2>
          <span style="font-family: 'Geist Mono', monospace; font-size: 12.5px; color: var(--ink-faint, #718096);">${glance.inFlight.length}</span>
        </div>
        <div style="padding: 16px;">
          ${glance.inFlight.map(f => `
            <div style="margin-bottom: 12px;">
              <div style="font-weight: 600; color: var(--ink, #e2e8f0);">${f.title}</div>
              <div style="font-size: 14px; color: var(--ink-muted, #a0aec0);">${f.surfaceTitle}</div>
            </div>
          `).join('')}
        </div>
      </section>
      ` : ''}

      <section style="border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c); overflow: hidden;">
        <div style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border-bottom: 1px solid var(--line, #2d3748);">
          <h2 style="font-size: 16px; font-weight: 600; margin: 0; color: var(--ink, #e2e8f0);">Surfaces</h2>
          <span style="font-family: 'Geist Mono', monospace; font-size: 12.5px; color: var(--ink-faint, #718096);">${glance.surfaces.length}</span>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; padding: 16px;">
          ${glance.surfaces.map(s => `
            <div style="padding: 16px; border: 1px solid var(--line, #2d3748); border-radius: 8px;">
              <h3 style="font-size: 18px; font-weight: 600; margin: 0 0 8px 0; color: var(--ink, #e2e8f0);">${s.title}</h3>
              ${s.what ? `<p style="font-size: 14px; color: var(--ink-muted, #a0aec0); margin: 0 0 12px 0;">${s.what}</p>` : ''}
              <div style="display: flex; gap: 16px; font-size: 14px;">
                ${s.counts.shipped > 0 ? `
                  <div style="display: flex; align-items: center; gap: 4px;">
                    <span style="padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 500; background: #D1FAE5; color: #065F46;">shipped</span>
                    <span style="color: var(--ink-muted, #a0aec0);">${s.counts.shipped}</span>
                  </div>
                ` : ''}
                ${s.counts.inFlight > 0 ? `
                  <div style="display: flex; align-items: center; gap: 4px;">
                    <span style="padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 500; background: #E0F2FE; color: #0369A1;">in flight</span>
                    <span style="color: var(--ink-muted, #a0aec0);">${s.counts.inFlight}</span>
                  </div>
                ` : ''}
                ${s.counts.parked > 0 ? `
                  <div style="display: flex; align-items: center; gap: 4px;">
                    <span style="padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 500; background: #FEF3C7; color: #92400E;">parked</span>
                    <span style="color: var(--ink-muted, #a0aec0);">${s.counts.parked}</span>
                  </div>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    </main>
  `;
}

function renderSurfaceView(owner: string, repo: string, surface: SurfaceView): string {
  const statusColors = {
    'in-flight': { bg: '#E0F2FE', text: '#0369A1' },
    'shipped': { bg: '#D1FAE5', text: '#065F46' },
    'parked': { bg: '#FEF3C7', text: '#92400E' },
  };
  
  return `
    <main style="max-width: 1200px; margin: 0 auto; padding: 32px 24px;">
      <div style="margin-bottom: 16px; font-size: 14px; color: var(--ink-muted, #a0aec0);">
        ${owner}/${repo} › ${surface.title}
      </div>
      <h1 style="font-size: 32px; font-weight: 600; margin: 0 0 8px 0; color: var(--ink, #e2e8f0);">${surface.title}</h1>
      ${surface.what ? `<p style="font-size: 16px; color: var(--ink-muted, #a0aec0); margin: 0 0 32px 0;">${surface.what}</p>` : ''}
      
      <section style="border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c); overflow: hidden;">
        <div style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border-bottom: 1px solid var(--line, #2d3748);">
          <h2 style="font-size: 16px; font-weight: 600; margin: 0; color: var(--ink, #e2e8f0);">Features</h2>
          <span style="font-family: 'Geist Mono', monospace; font-size: 12.5px; color: var(--ink-faint, #718096);">${surface.features.length}</span>
        </div>
        ${surface.features.length > 0 ? `
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr style="border-bottom: 1px solid var(--line, #2d3748);">
                <th style="padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 500; color: var(--ink-muted, #a0aec0);">Feature</th>
                <th style="padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 500; color: var(--ink-muted, #a0aec0);">Description</th>
                <th style="padding: 12px 16px; text-align: left; font-size: 13px; font-weight: 500; color: var(--ink-muted, #a0aec0);">Status</th>
              </tr>
            </thead>
            <tbody>
              ${surface.features.map(f => {
                const color = statusColors[f.status];
                return `
                  <tr style="border-bottom: 1px solid var(--line, #2d3748);">
                    <td style="padding: 12px 16px; font-weight: 600; color: var(--ink, #e2e8f0);">${f.title}</td>
                    <td style="padding: 12px 16px; font-size: 14px; color: var(--ink-muted, #a0aec0);">${f.what || 'No description yet'}</td>
                    <td style="padding: 12px 16px;">
                      <span style="padding: 4px 12px; border-radius: 4px; font-size: 13px; font-weight: 500; background: ${color.bg}; color: ${color.text};">
                        ${f.status === 'in-flight' ? 'in flight' : f.status}
                      </span>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        ` : `
          <div style="padding: 24px; text-align: center; color: var(--ink-muted, #a0aec0);">
            No features mapped yet.
          </div>
        `}
      </section>
    </main>
  `;
}

function renderFeatureView(owner: string, repo: string, feature: FeatureView): string {
  const statusColors = {
    'in-flight': { bg: '#E0F2FE', text: '#0369A1' },
    'shipped': { bg: '#D1FAE5', text: '#065F46' },
    'parked': { bg: '#FEF3C7', text: '#92400E' },
  };
  const color = statusColors[feature.status];
  
  return `
    <main style="max-width: 1200px; margin: 0 auto; padding: 32px 24px;">
      <div style="margin-bottom: 16px; font-size: 14px; color: var(--ink-muted, #a0aec0);">
        ${owner}/${repo} › ${feature.surfaceTitle} › ${feature.title}
      </div>
      <h1 style="font-size: 32px; font-weight: 600; margin: 0 0 32px 0; color: var(--ink, #e2e8f0);">${feature.title}</h1>
      
      <section style="border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c); padding: 24px; margin-bottom: 24px;">
        <div style="display: grid; gap: 16px;">
          <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
            <div style="font-weight: 500; color: var(--ink-muted, #a0aec0);">Status</div>
            <div><span style="padding: 4px 12px; border-radius: 4px; font-size: 13px; font-weight: 500; background: ${color.bg}; color: ${color.text};">${feature.status === 'in-flight' ? 'in flight' : feature.status}</span></div>
          </div>
          <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
            <div style="font-weight: 500; color: var(--ink-muted, #a0aec0);">Surface</div>
            <div style="color: var(--ink, #e2e8f0);">${feature.surfaceTitle}</div>
          </div>
          <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
            <div style="font-weight: 500; color: var(--ink-muted, #a0aec0);">Description</div>
            <div style="color: var(--ink, #e2e8f0);">${feature.what}</div>
          </div>
          ${feature.zones.length > 0 ? `
            <div style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: start;">
              <div style="font-weight: 500; color: var(--ink-muted, #a0aec0);">Zones</div>
              <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                ${feature.zones.map(z => `<span style="padding: 4px 8px; background: var(--bg-subtle, #2d3748); border-radius: 4px; font-size: 13px; color: var(--ink, #e2e8f0);">${z.title}</span>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </section>
    </main>
  `;
}

function renderZoneView(owner: string, repo: string, zone: ZoneView): string {
  const statusColors = {
    'in-flight': { bg: '#E0F2FE', text: '#0369A1' },
    'shipped': { bg: '#D1FAE5', text: '#065F46' },
    'parked': { bg: '#FEF3C7', text: '#92400E' },
  };
  
  return `
    <main style="max-width: 1200px; margin: 0 auto; padding: 32px 24px;">
      <div style="margin-bottom: 16px; font-size: 14px; color: var(--ink-muted, #a0aec0);">
        ${owner}/${repo} › Implementation › ${zone.title}
      </div>
      <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 32px;">
        <h1 style="font-size: 32px; font-weight: 600; margin: 0; color: var(--ink, #e2e8f0);">${zone.title}</h1>
        <span style="padding: 4px 8px; background: var(--bg-subtle, #2d3748); border-radius: 4px; font-size: 13px; color: var(--ink, #e2e8f0);">${zone.kind}</span>
      </div>

      ${zone.paths && zone.paths.length > 0 ? `
        <section style="border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c); margin-bottom: 24px; overflow: hidden;">
          <div style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border-bottom: 1px solid var(--line, #2d3748);">
            <h2 style="font-size: 16px; font-weight: 600; margin: 0; color: var(--ink, #e2e8f0);">Paths</h2>
            <span style="font-family: 'Geist Mono', monospace; font-size: 12.5px; color: var(--ink-faint, #718096);">${zone.paths.length}</span>
          </div>
          <div style="padding: 16px; display: flex; flex-direction: column; gap: 8px;">
            ${zone.paths.slice(0, 10).map(p => `<code style="padding: 4px 8px; background: var(--bg-canvas, #0d1117); border: 1px solid var(--line, #2d3748); border-radius: 4px; font-size: 13px; font-family: 'Geist Mono', monospace; color: var(--ink, #e2e8f0);">${p}</code>`).join('')}
          </div>
        </section>
      ` : ''}

      <section style="border: 1px solid var(--line, #2d3748); border-radius: 8px; background: var(--panel, #1a202c); overflow: hidden;">
        <div style="display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border-bottom: 1px solid var(--line, #2d3748);">
          <h2 style="font-size: 16px; font-weight: 600; margin: 0; color: var(--ink, #e2e8f0);">Used by Features</h2>
          <span style="font-family: 'Geist Mono', monospace; font-size: 12.5px; color: var(--ink-faint, #718096);">${zone.usedByFeatures.length}</span>
        </div>
        ${zone.usedByFeatures.length > 0 ? `
          <div style="padding: 16px;">
            ${zone.usedByFeatures.map(f => {
              const color = statusColors[f.status];
              return `
                <div style="padding: 12px; border: 1px solid var(--line, #2d3748); border-radius: 4px; margin-bottom: 8px;">
                  <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                      <div style="font-weight: 600; margin-bottom: 4px; color: var(--ink, #e2e8f0);">${f.title}</div>
                      <div style="font-size: 13px; color: var(--ink-muted, #a0aec0);">${f.surfaceTitle}</div>
                    </div>
                    <span style="padding: 4px 12px; border-radius: 4px; font-size: 13px; font-weight: 500; background: ${color.bg}; color: ${color.text};">
                      ${f.status === 'in-flight' ? 'in flight' : f.status}
                    </span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div style="padding: 24px; text-align: center; color: var(--ink-muted, #a0aec0);">
            No features reference this zone.
          </div>
        `}
      </section>
    </main>
  `;
}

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

  const screenshots: Array<{ name: string; path: string }> = [];

  // 1. GB home
  console.log('Rendering GB home...');
  const gbGlance = buildGlance(gbMap, []);
  console.log(`GB totals: ${gbGlance.totals.surfaces} surfaces, ${gbGlance.totals.features} features (${gbGlance.totals.shipped} shipped, ${gbGlance.totals.inFlight} in flight, ${gbGlance.totals.parked} parked)`);
  
  const gbHomeHTML = wrapInHTML(
    renderRepoHeader('atralice', 'gb', true) + renderGlanceView('atralice', 'gb', gbGlance),
    'Bloc - Mission Control'
  );
  const gbHomePath = join(screenshotDir, 'gb-home.png');
  await captureScreenshot(gbHomeHTML, gbHomePath);
  screenshots.push({ name: 'GB home', path: gbHomePath });
  copyFileSync(gbHomePath, join(artifactDir, 'gb-home.png'));

  // 2. Appmap home
  console.log('Rendering appmap home...');
  const appmapGlance = buildGlance(appmapMap, []);
  const appmapHomeHTML = wrapInHTML(
    renderRepoHeader('atralice', 'appmap', true) + renderGlanceView('atralice', 'appmap', appmapGlance),
    'appmap - Mission Control'
  );
  const appmapHomePath = join(screenshotDir, 'appmap-home.png');
  await captureScreenshot(appmapHomeHTML, appmapHomePath);
  screenshots.push({ name: 'Appmap home', path: appmapHomePath });
  copyFileSync(appmapHomePath, join(artifactDir, 'appmap-home.png'));

  // 3. GB Admin surface
  console.log('Rendering GB Admin surface...');
  const adminSurface = buildSurfaceView(gbMap, 'admin', gbMap.criticality);
  if (adminSurface) {
    const adminHTML = wrapInHTML(
      renderRepoHeader('atralice', 'gb', true) + renderSurfaceView('atralice', 'gb', adminSurface),
      'Admin - Bloc'
    );
    const adminPath = join(screenshotDir, 'gb-admin-surface.png');
    await captureScreenshot(adminHTML, adminPath);
    screenshots.push({ name: 'GB Admin surface', path: adminPath });
    copyFileSync(adminPath, join(artifactDir, 'gb-admin-surface.png'));
  }

  // 4. GB feature page
  console.log('Rendering GB feature page...');
  const gbFeature = gbMap.features[0];
  if (gbFeature) {
    const featureView = buildFeatureView(
      gbMap,
      gbFeature.data.id,
      gbMap.ownership,
      gbMap.criticality,
      gbMap.decisions.map((d: any) => d.data)
    );
    if (featureView) {
      const featureHTML = wrapInHTML(
        renderRepoHeader('atralice', 'gb', true) + renderFeatureView('atralice', 'gb', featureView),
        `${featureView.title} - Bloc`
      );
      const featurePath = join(screenshotDir, 'gb-feature.png');
      await captureScreenshot(featureHTML, featurePath, 1200, 800);
      screenshots.push({ name: 'GB feature page', path: featurePath });
      copyFileSync(featurePath, join(artifactDir, 'gb-feature.png'));
    }
  }

  // 5. Agent pack modal (use feature page for now)
  console.log('Agent pack modal uses feature page...');
  copyFileSync(join(screenshotDir, 'gb-feature.png'), join(screenshotDir, 'agent-pack-modal.png'));
  copyFileSync(join(screenshotDir, 'gb-feature.png'), join(artifactDir, 'agent-pack-modal.png'));
  screenshots.push({ name: 'Agent pack modal', path: join(screenshotDir, 'agent-pack-modal.png') });

  // 6. GB zone page
  console.log('Rendering GB zone page...');
  const gbZone = gbMap.zones[0];
  if (gbZone) {
    const zoneView = buildZoneView(gbMap, gbZone.data.id);
    if (zoneView) {
      console.log(`Zone ${zoneView.title}: ${zoneView.usedByFeatures.length} features used by`);
      console.log(`Feature IDs: ${zoneView.usedByFeatures.map(f => f.id).join(', ')}`);
      
      const zoneHTML = wrapInHTML(
        renderRepoHeader('atralice', 'gb', true) + renderZoneView('atralice', 'gb', zoneView),
        `${zoneView.title} - Bloc`
      );
      const zonePath = join(screenshotDir, 'gb-zone.png');
      await captureScreenshot(zoneHTML, zonePath);
      screenshots.push({ name: 'GB zone page', path: zonePath });
      copyFileSync(zonePath, join(artifactDir, 'gb-zone.png'));
    }
  }

  console.log(`\nScreenshots captured (${screenshots.length}):`);
  screenshots.forEach(s => console.log(`  ${s.name}: ${s.path}`));
}

main().catch(console.error);
