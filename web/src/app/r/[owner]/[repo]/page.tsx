import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { MapStatusScreen } from './MapStatusScreen';
import { RepoHeader } from './RepoHeader';
import GlanceView from './GlanceView';
import { buildGlance } from '@/lib/glance';
import { withTimeout } from '@/lib/with-timeout';
import { requireUser } from '@/lib/auth';
import { loadWaitingStrip } from '@/lib/waiting-service';
import { loadBranchInbox } from '@/lib/inbox-service';
import { loadDashboard } from '@/lib/dashboard-service';
import { answerOnBranch } from '@/lib/answer-actions';
import { canOversee, signedInPerson } from '@/lib/signed-in-person';

export default async function RepoPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const loaded = await loadRepoView(owner, repo);
  const { map, warnings, branchView, token } = loaded;

  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;

  const glance = buildGlance(map, warnings);
  const { token: user } = await requireUser();
  // Not awaited: the page shows at once, and the lists stream in when GitHub answers. After 8 s a slow GitHub cannot hold the page open.
  const waiting = withTimeout(loadWaitingStrip(owner, repo, map, user?.login), 8000, null);
  const inbox = loadBranchInbox(owner, repo);
  const dashboard = withTimeout(loadDashboard(owner, repo, token, map, user, inbox, waiting), 10000, null);

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} overseer={canOversee(map, signedInPerson(map, user))} />
      <GlanceView owner={owner} repo={repo} glance={glance} waiting={waiting} dashboard={dashboard} answer={answerOnBranch} />
    </div>
  );
}
