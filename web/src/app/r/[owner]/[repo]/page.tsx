import { requireRepoToken } from '@/lib/auth';
import { loadMapFromGitHub } from '@/lib/map-service';
import MapView from './MapView';
import EmptyMapState from './EmptyMapState';
import { RepoHeader } from './RepoHeader';

export default async function RepoPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const { map } = await loadMapFromGitHub(owner, repo, await requireRepoToken(owner, repo));

  // Empty state: no `.map/appmap.yaml`, or nothing in the map. Validation errors still show the map.
  const missingConfig = map.errors.some(e => e.file === '.map/appmap.yaml' && e.error.includes('not found'));
  if (missingConfig || (map.surfaces.length === 0 && map.features.length === 0 && map.zones.length === 0)) {
    return <EmptyMapState owner={owner} repo={repo} />;
  }

  const mapData = {
    surfaces: map.surfaces.map(s => s.data),
    features: map.features.map(f => f.data),
    zones: map.zones.map(z => z.data),
    ownership: map.ownership,
    criticality: map.criticality,
    errors: map.errors,
  };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} />
      <MapView owner={owner} repo={repo} mapData={mapData} />
    </div>
  );
}
