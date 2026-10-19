import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildControlView } from '@/lib/glance';
import { requireUser } from '@/lib/auth';
import { signedInPerson } from '@/lib/signed-in-person';
import { sendControlChanges } from '@/lib/control-actions';
import { loadControlRequests } from '@/lib/control-requests-service';
import { withTimeout } from '@/lib/with-timeout';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import ControlView from './ControlView';
import { inviteStakeholder } from '@/lib/invite-actions';

export default async function ControlPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map }, { token }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} />;
  }

  // The invited person too (D-172-1): by person id, not by GitHub login.
  const person = signedInPerson(map, token);
  const isStakeholder = !!person && person.id === map.control.stakeholder;
  // Her own requests that wait for the developer's agent (#95). The developer sees them in Needs you instead.
  const pending = isStakeholder ? await withTimeout(loadControlRequests(owner, repo), 8000, null) : null;

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <ControlView owner={owner} repo={repo} control={buildControlView(map)} invite={person && person.id === map.control.developer ? inviteStakeholder : undefined} send={isStakeholder ? sendControlChanges : undefined} pending={pending} />
    </div>
  );
}
