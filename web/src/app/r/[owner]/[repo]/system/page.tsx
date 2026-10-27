import { systemMap } from '@appmap/core';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { requireUser } from '@/lib/auth';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import SystemView from './SystemView';

// What the apps run on: the apps, their modules, and the data sources and services (D-68). Not one of the pages of an
// invited person (D-69): it is a code view.
export default async function SystemPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const [{ map }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);
  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} />;
  return (
    // One screen, as the map: the header, then the system fills the rest.
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <main style={{ flex: '1 1 0', minHeight: 0 }}>
        <SystemView owner={owner} repo={repo} system={systemMap(map)} />
      </main>
    </div>
  );
}
