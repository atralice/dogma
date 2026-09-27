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

function wrapInHTML(content: string, title: string): string {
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
<body>
  ${content}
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
    }
  }

  // 5. Agent pack modal (use feature page)
  writeFileSync(join(tempDir, 'agent-pack-modal.html'), readFileSync(join(tempDir, 'gb-feature.html')));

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
