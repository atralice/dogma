import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { MapStatusScreen } from './MapStatusScreen';
import { RepoHeader } from './RepoHeader';
import GlanceView from './GlanceView';
import { buildGlance } from '@/lib/glance';
import { loadActivity, loadGlanceHistory } from '@/lib/map-history';
import { withTimeout } from '@/lib/glance-history';
import { requireUser } from '@/lib/auth';
import { loadWaitingStrip } from '@/lib/waiting-service';
import { loadBranchInbox } from '@/lib/inbox-service';
import { loadDashboard } from '@/lib/dashboard-service';
import { answerOnBranch } from '@/lib/answer-actions';
import { approveOnBranch } from '@/lib/approval-actions';
import { loadPullApprovals } from '@/lib/approvals-service';

export default async function RepoPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const loaded = await loadRepoView(owner, repo);
  const { map, warnings, branchView, token } = loaded;

  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;

  const glance = buildGlance(map, warnings);
  // Not awaited: the numbers show at once, and the charts stream in when GitHub answers.
  // After 8 s the page shows no chart, so a slow GitHub cannot hold the page open.
  const history = withTimeout(loadGlanceHistory(owner, repo, token, loaded), 8000, null);
  const activity = withTimeout(loadActivity(owner, repo, token), 8000, null);
  const { token: user } = await requireUser();
  const waiting = withTimeout(loadWaitingStrip(owner, repo, map, user?.login), 8000, null);
  const inbox = loadBranchInbox(owner, repo);
  const approvals = loadPullApprovals(owner, repo);
  const dashboard = withTimeout(loadDashboard(owner, repo, token, map, user?.login, inbox, waiting, approvals), 10000, null);

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <GlanceView owner={owner} repo={repo} glance={glance} history={history} activity={activity} waiting={waiting} dashboard={dashboard} answer={answerOnBranch} approve={approveOnBranch} />
    </div>
  );
}
