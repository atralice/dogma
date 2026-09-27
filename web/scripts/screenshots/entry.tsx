import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadMap } from '@appmap/core';
import type { AppMap } from '@appmap/core';
import { buildGlance, buildSurfaceView, buildFeatureView, buildZoneView } from '@/lib/glance';
import GlanceView from '@/app/r/[owner]/[repo]/GlanceView';
import SurfaceView from '@/app/r/[owner]/[repo]/s/[surface]/SurfaceView';
import FeatureView from '@/app/r/[owner]/[repo]/f/[feature]/FeatureView';
import ZoneView from '@/app/r/[owner]/[repo]/z/[zone]/ZoneView';
import { RepoHeader } from '@/app/r/[owner]/[repo]/RepoHeader';
import { setPath } from './stubs/navigation';

const GB_MAP_DIR = process.env.GB_MAP_DIR;
if (!GB_MAP_DIR) {
  throw new Error('GB_MAP_DIR environment variable is required');
}
const gbMapDir: string = GB_MAP_DIR;

// When bundled, __dirname will be the temp dir, so use a fixed path
const projectRoot = '/workspace';
const tempDir = '/tmp/screenshots-html';

// VirtualFS implementation
class DiskFS {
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
    const { readdirSync } = require('fs');
    return readdirSync(join(this.root, path));
  }
}

function wrapInHTML(content: string, title: string, extraBody?: string): string {
  const uiCss = readFileSync('/workspace/ui/dist/styles.css', 'utf-8');
  const resetCss = readFileSync('/workspace/web/src/app/reset.css', 'utf-8');
  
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
<body style="font-family: Geist, Helvetica Neue, system-ui, sans-serif; font-size: 14px; line-height: 21px; color: var(--text-default); background-color: var(--bg-canvas); -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;">
  ${content}${extraBody || ''}
</body>
</html>`;
}

async function main() {
  mkdirSync(tempDir, { recursive: true });

  console.log('Loading maps...');
  const appmapFs = new DiskFS('/workspace/.map');
  const appmapMap = await loadMap(appmapFs, '.');
  
  const gbFs = new DiskFS(gbMapDir);
  const gbMap = await loadMap(gbFs, '.');

  const gbGlance = buildGlance(gbMap, []);
  console.log(`GB totals: ${gbGlance.totals.surfaces} surfaces, ${gbGlance.totals.features} features (${gbGlance.totals.shipped} shipped, ${gbGlance.totals.inFlight} in flight, ${gbGlance.totals.parked} parked)`);

  // 1. GB home
  console.log('Rendering GB home...');
  setPath('/r/atralice/gb');
  const gbHomeContent = renderToStaticMarkup(
    <>
      <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
      <GlanceView owner="atralice" repo="gb" glance={gbGlance} />
    </>
  );
  writeFileSync(join(tempDir, 'gb-home.html'), wrapInHTML(gbHomeContent, 'Bloc - Mission Control'));

  // 2. Appmap home
  console.log('Rendering appmap home...');
  const appmapGlance = buildGlance(appmapMap, []);
  setPath('/r/atralice/appmap');
  const appmapHomeContent = renderToStaticMarkup(
    <>
      <RepoHeader owner="atralice" repo="appmap" config={appmapMap.config} />
      <GlanceView owner="atralice" repo="appmap" glance={appmapGlance} />
    </>
  );
  writeFileSync(join(tempDir, 'appmap-home.html'), wrapInHTML(appmapHomeContent, 'appmap - Mission Control'));

  // 3. GB Admin surface
  console.log('Rendering GB Admin surface...');
  const adminSurface = buildSurfaceView(gbMap, 'admin', gbMap.criticality);
  if (adminSurface) {
    setPath('/r/atralice/gb/s/admin');
    const adminContent = renderToStaticMarkup(
      <>
        <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
        <SurfaceView owner="atralice" repo="gb" surface={adminSurface} />
      </>
    );
    writeFileSync(join(tempDir, 'gb-admin-surface.html'), wrapInHTML(adminContent, 'Admin - Bloc'));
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
      setPath(`/r/atralice/gb/f/${gbFeature.data.id}`);
      const featureContent = renderToStaticMarkup(
        <>
          <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
          <FeatureView owner="atralice" repo="gb" feature={featureView} />
        </>
      );
      writeFileSync(join(tempDir, 'gb-feature.html'), wrapInHTML(featureContent, `${featureView.title} - Bloc`));

      // 5. Agent pack modal (render modal overlay HTML directly)
      console.log('Rendering agent pack modal...');
      const mockPackMarkdown = `# Feature: ${gbFeature.data.title}\n\n**ID:** feature:${gbFeature.data.id}\n**Surface:** ${gbFeature.data.surface}\n**Status:** ${gbFeature.data.status}\n\n## What\n${gbFeature.data.what}\n\n${gbFeature.data.why ? `## Why\n${gbFeature.data.why}\n\n` : ''}## Zones\n${gbFeature.data.zones?.map(z => `- ${z}`).join('\n') || 'None'}`;
      
      const modalOverlay = `
<dialog open style="box-sizing: border-box; max-height: calc(100vh - 64px); margin-top: 12vh; margin-inline: auto; margin-bottom: auto; padding: 0; overflow: hidden; border-width: 0; border-radius: 8px; background-color: var(--bg-panel); color: var(--text-default); box-shadow: 0 24px 48px rgba(0,0,0,0.4); font-family: Geist, Helvetica Neue, system-ui, sans-serif; font-size: 14px; line-height: 21px; width: min(800px, calc(100vw - 32px)); position: fixed; z-index: 100;">
  <div style="display: flex; flex-direction: column; max-height: inherit;">
    <header style="display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 16px 16px 12px 24px;">
      <div>
        <h2 style="margin: 0; margin-top: 4px; font-size: 16px; line-height: 24px; font-weight: 600;">Agent Pack</h2>
      </div>
      <button type="button" style="flex-shrink: 0; width: 28px; height: 28px; border: 0; border-radius: 4px; background: transparent; font-size: 20px; line-height: 1; color: var(--text-faint); cursor: pointer;">×</button>
    </header>
    <div style="padding: 24px 24px 24px 24px; overflow-y: auto;">
      <div style="display: flex; gap: 8px; margin-bottom: 16px;">
        <button style="padding: 6px 12px; border: 1px solid var(--border-default); border-radius: 4px; background: var(--bg-raised); color: var(--text-default); font-size: 13px; font-weight: 500; cursor: pointer;">Copy markdown</button>
        <button style="padding: 6px 12px; border: 1px solid var(--border-default); border-radius: 4px; background: var(--bg-raised); color: var(--text-default); font-size: 13px; font-weight: 500; cursor: pointer;">Copy JSON</button>
      </div>
      <pre style="max-height: 500px; overflow: auto; padding: 16px; background: var(--bg-canvas); border: 1px solid var(--border-default); border-radius: 6px; font-family: Geist Mono, ui-monospace, monospace; font-size: 13px; line-height: 19px; white-space: pre-wrap; word-break: break-word;">${mockPackMarkdown}</pre>
    </div>
  </div>
</dialog>
<div style="position: fixed; inset: 0; background-color: rgba(0,0,0,0.6); z-index: 99;"></div>`;
      
      writeFileSync(join(tempDir, 'agent-pack-modal.html'), wrapInHTML(featureContent, `Agent Pack - ${featureView.title}`, modalOverlay));
    }
  }

  // 6. GB zone page (admin-app)
  console.log('Rendering GB zone page (admin-app)...');
  const zoneView = buildZoneView(gbMap, 'admin-app');
  if (zoneView) {
    console.log(`Zone ${zoneView.title}: ${zoneView.usedByFeatures.length} features`);
    console.log(`Feature IDs: ${zoneView.usedByFeatures.map(f => f.id).join(', ')}`);
    
    setPath('/r/atralice/gb/z/admin-app');
    const zoneContent = renderToStaticMarkup(
      <>
        <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
        <ZoneView owner="atralice" repo="gb" zone={zoneView} />
      </>
    );
    writeFileSync(join(tempDir, 'gb-zone.html'), wrapInHTML(zoneContent, `${zoneView.title} - Bloc`));
  }

  console.log(`\nHTML files written to ${tempDir}`);
  console.log('Ready for Playwright screenshot capture');
}

main().catch(console.error);
