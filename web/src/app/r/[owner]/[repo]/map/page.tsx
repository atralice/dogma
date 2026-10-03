import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildMapGraphs } from '@/lib/map-graph';
import { requireUser } from '@/lib/auth';
import { personByGithub } from '@appmap/core';
import { RepoHeader } from '../RepoHeader';
import MapView from './MapView';
import { Text } from '@appmap/ui';

export default async function MapPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map, otherBranch }, { session, token }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return (
      <div>
        <RepoHeader owner={owner} repo={repo} />
        <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
          <Text tone="muted">Map not available</Text>
        </main>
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
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <MapView owner={owner} repo={repo} graphs={buildMapGraphs(map)} actor={actor} today={new Date().toISOString().slice(0, 10)} />
    </div>
  );
}
