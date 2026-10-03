import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildControlView } from '@/lib/glance';
import { requireUser } from '@/lib/auth';
import { personByGithub } from '@appmap/core';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import ControlView from './ControlView';

export default async function ControlPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map, otherBranch }, { session, token }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={otherBranch} />;
  }

  const person = personByGithub(map, token?.login);
  const actor = person
    ? { personId: person.id, name: person.name, login: token?.login }
    : { name: session.user?.name ?? token?.login ?? 'Someone', login: token?.login };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <ControlView owner={owner} repo={repo} control={buildControlView(map)} actor={actor} today={new Date().toISOString().slice(0, 10)} />
    </div>
  );
}
