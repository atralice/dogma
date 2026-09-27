import { Callout } from '@appmap/ui';
import { requireRepoToken } from '@/lib/auth';
import { loadMapFromGitHub } from '@/lib/map-service';
import { mapStatus } from '@/lib/map-status';
import MapView from './MapView';
import EmptyMapState from './EmptyMapState';
import { RepoHeader } from './RepoHeader';

export default async function RepoPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const { map, warnings } = await loadMapFromGitHub(owner, repo, await requireRepoToken(owner, repo));

  const status = mapStatus(map);
  if (status.kind === 'missing') {
    return <EmptyMapState owner={owner} repo={repo} />;
  }
  if (status.kind === 'error') {
    return (
      <div>
        <RepoHeader owner={owner} repo={repo} />
        <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
          <Callout tone="crit" title="Couldn't load .map/appmap.yaml" role="alert">
            {status.message}
          </Callout>
        </main>
      </div>
    );
  }

  const mapData = {
    surfaces: map.surfaces.map(s => s.data),
    features: map.features.map(f => f.data),
    zones: map.zones.map(z => z.data),
    ownership: map.ownership,
    criticality: map.criticality,
    warnings,
  };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} />
      <MapView owner={owner} repo={repo} mapData={mapData} />
    </div>
  );
}
