import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildAppMapView } from '@/lib/app-map';
import { requireUser } from '@/lib/auth';
import { ONBOARD_PROMPT } from '@appmap/core';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import AppMapView from './AppMapView';
import { NoAppMap } from './NoAppMap';

// The Map tab shows the app map (.map/nodes/). It is the one map (D-46): a repo with no nodes yet gets the way to draft them.
export default async function MapPage({ params, searchParams }: { params: Promise<{ owner: string; repo: string }>; searchParams: Promise<{ node?: string; view?: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map, branchView }, , query] = await Promise.all([loadRepoView(owner, repo), requireUser(), searchParams]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      {map.nodes?.length ? (
        <AppMapView owner={owner} repo={repo} view={buildAppMapView(map)} branch={branchView.current} initialSelected={query.node} initialView={query.view} />
      ) : (
        <NoAppMap owner={owner} repo={repo} onboardPrompt={ONBOARD_PROMPT} />
      )}
    </div>
  );
}
