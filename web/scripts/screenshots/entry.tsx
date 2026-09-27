import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadMap, whoowns, formatPackMarkdown, formatWhoOwnsMarkdown } from '@appmap/core';
import type { AppMap } from '@appmap/core';
import { buildGlance, buildSurfaceView, buildFeatureView, buildZoneView } from '@/lib/glance';
import GlanceView from '@/app/r/[owner]/[repo]/GlanceView';
import SurfaceView from '@/app/r/[owner]/[repo]/s/[surface]/SurfaceView';
import FeatureView from '@/app/r/[owner]/[repo]/f/[feature]/FeatureView';
import ZoneView from '@/app/r/[owner]/[repo]/z/[zone]/ZoneView';
import ImplementationView from '@/app/r/[owner]/[repo]/implementation/ImplementationView';
import ControlView from '@/app/r/[owner]/[repo]/control/ControlView';
import { RepoHeader } from '@/app/r/[owner]/[repo]/RepoHeader';
import { setPath } from './stubs/navigation';

const GB_MAP_DIR = process.env.GB_MAP_DIR;
if (!GB_MAP_DIR) {
  console.error('Error: GB_MAP_DIR environment variable is required');
  console.error('Usage: GB_MAP_DIR=/path/to/map npm run screenshots');
  process.exit(1);
}
const gbMapDir: string = GB_MAP_DIR;

// Find the monorepo root (where package.json has workspaces)
const cwd = process.cwd();
const projectRoot = cwd.endsWith('/web') ? resolve(cwd, '..') : cwd;
const appmapDir = join(projectRoot, '.map');
const tempDir = process.env.TEMP_DIR || join(projectRoot, 'web/.screenshots/html');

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
<body style="font-family: Geist, Helvetica Neue, system-ui, sans-serif; font-size: 14px; line-height: 21px; color: var(--text-default); background-color: var(--bg-canvas); -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;">
  ${content}${extraBody || ''}
</body>
</html>`;
}

async function main() {
  try {
    mkdirSync(tempDir, { recursive: true });

    console.log('Loading maps...');
    const appmapFs = new DiskFS(appmapDir);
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
    const adminSurface = buildSurfaceView(gbMap, 'admin', gbMap.criticality, gbMap.ownership);
    if (!adminSurface) {
      console.error('Error: Could not build admin surface view');
      process.exit(1);
    }
    setPath('/r/atralice/gb/s/admin');
    const adminContent = renderToStaticMarkup(
      <>
        <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
        <SurfaceView owner="atralice" repo="gb" surface={adminSurface} appName={gbMap.config.name} />
      </>
    );
    writeFileSync(join(tempDir, 'gb-admin-surface.html'), wrapInHTML(adminContent, 'Admin - Bloc'));

    // 4. GB feature page
    console.log('Rendering GB feature page...');
    const gbFeature = gbMap.features[0];
    if (!gbFeature) {
      console.error('Error: No features found in GB map');
      process.exit(1);
    }
    const featureView = buildFeatureView(
      gbMap,
      gbFeature.data.id,
      gbMap.ownership,
      gbMap.criticality,
      gbMap.decisions.map((d: any) => d.data)
    );
    if (!featureView) {
      console.error(`Error: Could not build feature view for ${gbFeature.data.id}`);
      process.exit(1);
    }
    setPath(`/r/atralice/gb/f/${gbFeature.data.id}`);
    const featureContent = renderToStaticMarkup(
      <>
        <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
        <FeatureView owner="atralice" repo="gb" feature={featureView} appName={gbMap.config.name} />
      </>
    );
    writeFileSync(join(tempDir, 'gb-feature.html'), wrapInHTML(featureContent, `${featureView.title} - Bloc`));

    // 5. Agent pack modal (render modal overlay with real pack output)
    console.log('Rendering agent pack modal...');
    const packResult = {
      type: 'feature' as const,
      data: {
        feature: gbFeature.data,
        surface: gbMap.surfaces.find(s => s.data.id === gbFeature.data.surface)!.data,
        zones: gbFeature.data.zones?.map(zid => gbMap.zones.find(z => z.data.id === zid)!.data) || [],
        decisions: gbMap.decisions.filter(d => d.data.subjects.includes(`feature:${gbFeature.data.id}`)).map(d => d.data),
        ownership: gbMap.ownership.find(o => o.subject === `feature:${gbFeature.data.id}`),
        criticality: gbMap.criticality.find(c => c.subject === `feature:${gbFeature.data.id}`),
        depends_on: gbFeature.data.depends_on || [],
      },
      schema_version: gbMap.config.schema_version,
    };
    const realPackMarkdown = formatPackMarkdown(packResult, { repo: 'atralice/gb', sha: '445bf72' });
    
    const modalOverlay = `
<dialog open style="box-sizing: border-box; max-height: calc(100vh - 64px); margin: auto; padding: 0; overflow: hidden; border-width: 0; border-radius: 8px; background-color: var(--bg-panel); color: var(--text-default); box-shadow: 0 24px 48px rgba(0,0,0,0.4); font-family: Geist, Helvetica Neue, system-ui, sans-serif; font-size: 14px; line-height: 21px; width: min(800px, calc(100vw - 32px)); position: fixed; inset: 0; z-index: 100;">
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
      <pre style="max-height: 500px; overflow: auto; padding: 16px; background: var(--bg-canvas); border: 1px solid var(--border-default); border-radius: 6px; font-family: Geist Mono, ui-monospace, monospace; font-size: 13px; line-height: 19px; white-space: pre-wrap; word-break: break-word;">${realPackMarkdown.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
    </div>
  </div>
</dialog>
<div style="position: fixed; inset: 0; background-color: rgba(0,0,0,0.6); z-index: 99;"></div>`;
    
    writeFileSync(join(tempDir, 'agent-pack-modal.html'), wrapInHTML(featureContent, `Agent Pack - ${featureView.title}`, modalOverlay));

    // 6. GB zone page (admin-app)
    console.log('Rendering GB zone page (admin-app)...');
    const zoneView = buildZoneView(gbMap, 'admin-app');
    if (!zoneView) {
      console.error('Error: Could not build zone view for admin-app');
      process.exit(1);
    }
    console.log(`Zone ${zoneView.title}: ${zoneView.usedByFeatures.length} features`);
    console.log(`Feature IDs: ${zoneView.usedByFeatures.map(f => f.id).join(', ')}`);
    
    setPath('/r/atralice/gb/z/admin-app');
    const zoneContent = renderToStaticMarkup(
      <>
        <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
        <ZoneView owner="atralice" repo="gb" zone={zoneView} appName={gbMap.config.name} />
      </>
    );
    writeFileSync(join(tempDir, 'gb-zone.html'), wrapInHTML(zoneContent, `${zoneView.title} - Bloc`));

    // 7. GB Workout Day feature
    console.log('Rendering GB Workout Day feature...');
    const workoutFeature = gbMap.features.find(f => f.data.id === 'workout-day');
    if (!workoutFeature) {
      console.error('Error: Workout Day feature not found');
      process.exit(1);
    }
    const workoutFeatureView = buildFeatureView(
      gbMap,
      workoutFeature.data.id,
      gbMap.ownership,
      gbMap.criticality,
      gbMap.decisions.map((d: any) => d.data)
    );
    if (!workoutFeatureView) {
      console.error('Error: Could not build workout day feature view');
      process.exit(1);
    }
    setPath(`/r/atralice/gb/f/${workoutFeature.data.id}`);
    const workoutContent = renderToStaticMarkup(
      <>
        <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
        <FeatureView owner="atralice" repo="gb" feature={workoutFeatureView} appName={gbMap.config.name} />
      </>
    );
    writeFileSync(join(tempDir, 'gb-feature-workout-day.html'), wrapInHTML(workoutContent, `${workoutFeatureView.title} - Bloc`));

    // 8. Implementation page
    console.log('Rendering implementation page...');
    const zones = gbMap.zones.map(z => z.data);
    const implContent = renderToStaticMarkup(
      <>
        <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
        <ImplementationView owner="atralice" repo="gb" zones={zones} />
      </>
    );
    writeFileSync(join(tempDir, 'implementation.html'), wrapInHTML(implContent, 'Implementation - Bloc'));

    // 9. Control page with real whoowns result
    console.log('Rendering control page...');
    const mapData = {
      surfaces: gbMap.surfaces.map(s => s.data),
      features: gbMap.features.map(f => f.data),
      zones: gbMap.zones.map(z => z.data),
      ownership: gbMap.ownership,
      criticality: gbMap.criticality,
    };
    
    // Pick the first critical item if one exists, or first feature
    const firstCritical = gbMap.criticality.find(c => c.level === 'critical');
    const subject = firstCritical?.subject || `feature:${gbMap.features[0].data.id}`;
    
    // Compute real whoowns result
    const whoOwnsResult = whoowns(gbMap, subject);
    const whoOwnsFormatted = {
      markdown: formatWhoOwnsMarkdown(whoOwnsResult, { repo: 'atralice/gb', sha: '445bf72' }),
      json: whoOwnsResult,
    };
    
    const controlContent = renderToStaticMarkup(
      <>
        <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
        <ControlView 
          owner="atralice" 
          repo="gb" 
          mapData={mapData} 
          selectedSubject={subject}
          whoOwnsResult={whoOwnsFormatted}
          subjectError={null}
        />
      </>
    );
    writeFileSync(join(tempDir, 'control.html'), wrapInHTML(controlContent, 'Control - Bloc'));

    console.log(`\nHTML files written to ${tempDir}`);
    console.log('Ready for Playwright screenshot capture');
  } catch (error) {
    console.error('Error during screenshot generation:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
