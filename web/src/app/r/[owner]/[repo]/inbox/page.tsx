import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { withTimeout } from '@/lib/with-timeout';
import { requireUser } from '@/lib/auth';
import { loadBranchInbox } from '@/lib/inbox-service';
import { loadDashboard } from '@/lib/dashboard-service';
import { answerOnBranch } from '@/lib/answer-actions';
import { stakeholderNeedsYou } from '@/lib/dashboard';
import { signedInPerson } from '@/lib/signed-in-person';
import { MapStatusScreen } from '../MapStatusScreen';
import { RepoHeader } from '../RepoHeader';
import { InboxView } from './InboxView';

// The Inbox: Needs you (D-185-1) and What changed, on a tab of their own, so the map has the whole Map tab.
export default async function InboxPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const [loaded, { token: user }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);
  const { map, token } = loaded;

  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} />;

  // Not awaited: the page shows at once, and the lists stream in when GitHub answers. After 10 s a slow GitHub cannot hold the page open.
  // The stakeholder sees only her decisions, with no GitHub links and no branch names: reviews and hand-offs to an agent
  // are the developer's work, and they show code.
  const me = signedInPerson(map, user);
  const plain = !!user?.invited || (!!me && me.id === map.control.stakeholder && me.id !== map.control.developer);
  const dashboard = withTimeout(loadDashboard(owner, repo, token, map, user, loadBranchInbox(owner, repo)), 10000, null).then(
    (v) => (v && plain ? { ...v, needsYou: stakeholderNeedsYou(v.needsYou) } : v),
  );

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <InboxView owner={owner} repo={repo} dashboard={dashboard} answer={answerOnBranch} plain={plain} />
    </div>
  );
}
