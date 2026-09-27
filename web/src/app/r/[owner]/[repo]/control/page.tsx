import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../RepoHeader';
import ControlView from './ControlView';
import { Text } from '@appmap/ui';
import { getWhoOwns } from '@/lib/actions';

export default async function ControlPage({ 
  params,
  searchParams,
}: { 
  params: Promise<{ owner: string; repo: string }>;
  searchParams: Promise<{ subject?: string }>;
}) {
  const { owner, repo } = await params;
  const { subject } = await searchParams;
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

  const mapData = {
    surfaces: map.surfaces.map(s => s.data),
    features: map.features.map(f => f.data),
    zones: map.zones.map(z => z.data),
    ownership: map.ownership,
    criticality: map.criticality,
  };

  // Fetch whoowns on server if subject is provided
  const initialWhoOwnsResult = subject ? await getWhoOwns(owner, repo, subject) : null;

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <ControlView 
        owner={owner} 
        repo={repo} 
        mapData={mapData} 
        initialSubject={subject} 
        initialWhoOwnsResult={initialWhoOwnsResult}
      />
    </div>
  );
}
