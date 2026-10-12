import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildMapGraphs } from '@/lib/map-graph';
import { buildAppMapView } from '@/lib/app-map';
import { requireUser } from '@/lib/auth';
import { personByGithub } from '@appmap/core';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import MapView from './MapView';
import AppMapView from './AppMapView';

// The Map tab shows the app map when the repo has one (.map/nodes/), and the lanes of features and modules when it
// has none. With an app map, the lanes are on the Implementation page.
export default async function MapPage({ params, searchParams }: { params: Promise<{ owner: string; repo: string }>; searchParams: Promise<{ node?: string; view?: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map, branchView }, { session, token }, query] = await Promise.all([loadRepoView(owner, repo), requireUser(), searchParams]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  if (map.nodes?.length) {
    return (
      <div>
        <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
        <AppMapView owner={owner} repo={repo} view={buildAppMapView(map)} branch={branchView.current} initialSelected={query.node} initialView={query.view} />
      </div>
    );
  }

  const login = token?.login;
  const person = personByGithub(map, login);
  const actor = person
    ? { personId: person.id, name: person.name, login }
    : { name: session.user?.name ?? login ?? 'Someone', login };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <MapView owner={owner} repo={repo} graphs={buildMapGraphs(map)} actor={actor} today={new Date().toISOString().slice(0, 10)} />
    </div>
  );
}
