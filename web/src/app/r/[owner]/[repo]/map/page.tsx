import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildMapGraph } from '@/lib/map-graph';
import { RepoHeader } from '../RepoHeader';
import MapView from './MapView';
import { Text } from '@appmap/ui';

export default async function MapPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const { map } = await loadRepoView(owner, repo);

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

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <MapView owner={owner} repo={repo} graph={buildMapGraph(map)} />
    </div>
  );
}
