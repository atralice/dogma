import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../RepoHeader';
import { Text } from '@appmap/ui';
import ImplementationView from './ImplementationView';

export default async function ImplementationPage({ 
  params 
}: { 
  params: Promise<{ owner: string; repo: string }> 
}) {
  const { owner, repo } = await params;
  const { map, otherBranch } = await loadRepoView(owner, repo);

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

  const zones = map.zones.map(z => z.data);

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <ImplementationView owner={owner} repo={repo} zones={zones} />
    </div>
  );
}
