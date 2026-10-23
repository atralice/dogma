import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildAppMapView } from '@/lib/app-map';
import { ONBOARD_PROMPT } from '@appmap/core';
import { MapStatusScreen } from './MapStatusScreen';
import { RepoHeader } from './RepoHeader';
import { requireUser } from '@/lib/auth';
import AppMapView from './map/AppMapView';
import { NoAppMap } from './map/NoAppMap';

// The home is the app map (spec section 2), the one map (D-46), with the whole screen. Needs you and What changed are on the Inbox tab.
export default async function RepoPage({ params, searchParams }: { params: Promise<{ owner: string; repo: string }>; searchParams: Promise<{ node?: string; view?: string }> }) {
  const { owner, repo } = await params;
  const [loaded, , query] = await Promise.all([loadRepoView(owner, repo), requireUser(), searchParams]);
  const { map } = loaded;

  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} />;

  return (
    // One screen: the header, then the map fills the rest, so the page never scrolls and the wheel always zooms the map.
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <main style={{ flex: '1 1 0', minHeight: 0 }}>
        {map.nodes?.length ? (
          <AppMapView owner={owner} repo={repo} view={buildAppMapView(map)} branch={loaded.branch} initialSelected={query.node} initialView={query.view} />
        ) : (
          <NoAppMap owner={owner} repo={repo} onboardPrompt={ONBOARD_PROMPT} />
        )}
      </main>
    </div>
  );
}
