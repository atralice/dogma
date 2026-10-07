import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { requireUser } from '@/lib/auth';
import { buildOverseerView } from '@/lib/overseer';
import { canOversee, signedInPerson } from '@/lib/signed-in-person';
import { withTimeout } from '@/lib/glance-history';
import { loadWaitingStrip } from '@/lib/waiting-service';
import { loadBranchInbox } from '@/lib/inbox-service';
import { loadDashboard } from '@/lib/dashboard-service';
import { stakeholderNeedsYou } from '@/lib/dashboard';
import { answerOnBranch } from '@/lib/answer-actions';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import OverseerView from './OverseerView';
import { sendControlChanges } from '@/lib/control-actions';
import { loadControlRequests } from '@/lib/control-requests-service';

/** The stakeholder's overseer view (spec 7). The stakeholder and the developer can open it; for others it is a 404. */
export default async function OverseerPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const [loaded, { token: user }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);
  const { map, branchView, token } = loaded;

  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;

  const me = signedInPerson(map, user);
  if (!canOversee(map, me)) notFound();

  const waiting = withTimeout(loadWaitingStrip(owner, repo, map, user?.login), 8000, null);
  // Answers post to GitHub as the AppMap App, so a person with no GitHub account can answer too (D-96-2: her answers are her approval).
  const dashboard = withTimeout(loadDashboard(owner, repo, token, map, user, loadBranchInbox(owner, repo), waiting), 10000, null).then(
    (v) => v && { ...v, needsYou: stakeholderNeedsYou(v.needsYou) },
  );

  const isStakeholder = me?.id === map.control.stakeholder;
  // Her own requests that wait for the developer's agent (#95). The developer sees them in Needs you instead.
  const pending = isStakeholder ? await withTimeout(loadControlRequests(owner, repo), 8000, null) : null;

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} overseer overseerOnly={!!user?.invited} />
      <OverseerView owner={owner} repo={repo} view={buildOverseerView(map)} isStakeholder={isStakeholder} dashboard={dashboard} answer={answerOnBranch} send={isStakeholder ? sendControlChanges : undefined} pending={pending} />
    </div>
  );
}
