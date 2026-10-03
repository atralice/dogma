import { createRoot } from 'react-dom/client';
import { ThemeRoot } from '@appmap/ui';
import type { AppMapConfig } from '@appmap/core';
import type { MapGraph, MapViewKind } from '@/lib/map-graph';
import type { EditActor } from '@/lib/map-edits';
import { RepoHeader } from '@/app/r/[owner]/[repo]/RepoHeader';
import MapView from '@/app/r/[owner]/[repo]/map/MapView';
import { setPath } from '../screenshots/stubs/navigation';

// Browser entry for the local map preview: the same components the app renders, fed from window data.
const data = (window as unknown as { __APPMAP_PREVIEW__: { owner: string; repo: string; config: AppMapConfig; graphs: Record<MapViewKind, MapGraph>; actor: EditActor | null } })
  .__APPMAP_PREVIEW__;
setPath(`/r/${data.owner}/${data.repo}/map`);

createRoot(document.getElementById('root')!).render(
  <ThemeRoot theme="dark" style={{ display: 'flow-root', minHeight: '100vh' }}>
    <RepoHeader owner={data.owner} repo={data.repo} config={data.config} />
    <MapView owner={data.owner} repo={data.repo} graphs={data.graphs} actor={data.actor} today={new Date().toISOString().slice(0, 10)} />
  </ThemeRoot>
);
