import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildAppMapView, plainAppMapView } from '@/lib/app-map';
import { ONBOARD_PROMPT } from '@appmap/core';
import { MapStatusScreen } from './MapStatusScreen';
import { RepoHeader } from './RepoHeader';
import { withTimeout } from '@/lib/with-timeout';
import { requireUser } from '@/lib/auth';
import { loadWaitingStrip } from '@/lib/waiting-service';
import { loadBranchInbox } from '@/lib/inbox-service';
import { loadDashboard } from '@/lib/dashboard-service';
import { answerOnBranch } from '@/lib/answer-actions';
import { stakeholderNeedsYou } from '@/lib/dashboard';
import { signedInPerson } from '@/lib/signed-in-person';
import { HomeView } from './HomeView';
import AppMapView from './map/AppMapView';
import { NoAppMap } from './map/NoAppMap';

// The home is the app map (spec section 2): Waiting on you, Needs you and What changed on top, the one map (D-46) under them.
export default async function RepoPage({ params, searchParams }: { params: Promise<{ owner: string; repo: string }>; searchParams: Promise<{ node?: string; view?: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [loaded, { token: user }, query] = await Promise.all([loadRepoView(owner, repo), requireUser(), searchParams]);
  const { map, branchView, token } = loaded;

  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;

  // Not awaited: the page shows at once, and the lists stream in when GitHub answers. After 8 s a slow GitHub cannot hold the page open.
  const waiting = withTimeout(loadWaitingStrip(owner, repo, map, user?.login), 8000, null);
  // The stakeholder sees only her decisions, with no GitHub links and no branch names: reviews and hand-offs to an agent
  // are the developer's work, and they show code.
  const me = signedInPerson(map, user);
  const plain = !!user?.invited || (!!me && me.id === map.control.stakeholder && me.id !== map.control.developer);
  const dashboard = withTimeout(loadDashboard(owner, repo, token, map, user, loadBranchInbox(owner, repo), waiting), 10000, null).then(
    (v) => (v && plain ? { ...v, needsYou: stakeholderNeedsYou(v.needsYou) } : v),
  );

  return (
    // One screen: the header (with the branch bar on a branch), then the home fills the rest.
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <HomeView owner={owner} repo={repo} waiting={waiting} dashboard={dashboard} answer={answerOnBranch} plain={plain}>
        {map.nodes?.length ? (
          <AppMapView owner={owner} repo={repo} view={user?.invited ? plainAppMapView(buildAppMapView(map)) : buildAppMapView(map)} branch={branchView.current} initialSelected={query.node} initialView={query.view} />
        ) : (
          <NoAppMap owner={owner} repo={repo} onboardPrompt={ONBOARD_PROMPT} />
        )}
      </HomeView>
    </div>
  );
}
