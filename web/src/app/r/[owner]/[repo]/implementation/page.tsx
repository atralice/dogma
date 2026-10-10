import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildMapGraphs } from '@/lib/map-graph';
import { requireUser } from '@/lib/auth';
import { personByGithub } from '@appmap/core';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import MapView from '../map/MapView';
import { ModulesPanel } from './ImplementationView';

// The code side of the map: features and modules in lanes, with control and edits as prompts, then every module.
export default async function ImplementationPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const [{ map, branchView }, { session, token }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  const login = token?.login;
  const person = personByGithub(map, login);
  const actor = person ? { personId: person.id, name: person.name, login } : { name: session.user?.name ?? login ?? 'Someone', login };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <MapView owner={owner} repo={repo} graphs={buildMapGraphs(map)} actor={actor} today={new Date().toISOString().slice(0, 10)} title="Implementation">
        <ModulesPanel owner={owner} repo={repo} modules={map.modules.map(m => m.data)} />
      </MapView>
    </div>
  );
}
