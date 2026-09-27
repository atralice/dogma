import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadMap } from '@appmap/core';
import ImplementationView from '@/app/r/[owner]/[repo]/implementation/ImplementationView';
import ControlView from '@/app/r/[owner]/[repo]/control/ControlView';
import { RepoHeader } from '@/app/r/[owner]/[repo]/RepoHeader';

const cwd = process.cwd();
const projectRoot = cwd.endsWith('/web') ? resolve(cwd, '..') : cwd;
const gbMapDir = '/tmp/.map';
const outputDir = join(projectRoot, 'web/.screenshots/html-extra');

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
  ${content}
</body>
</html>`;
}

async function main() {
  mkdirSync(outputDir, { recursive: true });

  console.log('Loading GB map...');
  const gbFs = new DiskFS(gbMapDir);
  const gbMap = await loadMap(gbFs, '.');

  // Implementation page
  console.log('Rendering implementation page...');
  const zones = gbMap.zones.map(z => z.data);
  const implContent = renderToStaticMarkup(
    <>
      <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
      <ImplementationView owner="atralice" repo="gb" zones={zones} />
    </>
  );
  writeFileSync(join(outputDir, 'implementation.html'), wrapInHTML(implContent, 'Implementation - Bloc'));

  // Control page with a selected feature
  console.log('Rendering control page...');
  const mapData = {
    surfaces: gbMap.surfaces.map(s => s.data),
    features: gbMap.features.map(f => f.data),
    zones: gbMap.zones.map(z => z.data),
    ownership: gbMap.ownership,
    criticality: gbMap.criticality,
  };
  
  // Pick the first critical item if one exists
  const firstCritical = gbMap.criticality.find(c => c.level === 'critical');
  const subject = firstCritical?.subject || `feature:${gbMap.features[0].data.id}`;
  
  const controlContent = renderToStaticMarkup(
    <>
      <RepoHeader owner="atralice" repo="gb" config={gbMap.config} />
      <ControlView 
        owner="atralice" 
        repo="gb" 
        mapData={mapData} 
        initialSubject={subject}
        initialWhoOwnsResult={null}
      />
    </>
  );
  writeFileSync(join(outputDir, 'control.html'), wrapInHTML(controlContent, 'Control - Bloc'));

  console.log(`Extra HTML files written to ${outputDir}`);
}

main().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});
