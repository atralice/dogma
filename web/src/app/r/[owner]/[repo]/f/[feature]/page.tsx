import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../../RepoHeader';
import FeatureView from './FeatureView';
import { buildFeatureView } from '@/lib/glance';

export default async function FeaturePage({ 
  params 
}: { 
  params: Promise<{ owner: string; repo: string; feature: string }> 
}) {
  const { owner, repo, feature: featureId } = await params;
  const { map } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return notFound();
  }

  const decisions = map.decisions.map(d => d.data);
  const featureView = buildFeatureView(map, featureId, map.ownership, map.criticality, decisions);
  if (!featureView) {
    return notFound();
  }

  // Check if feature or its surface is deprecated
  const feature = map.features.find(f => f.data.id === featureId);
  const surface = feature ? map.surfaces.find(s => s.data.id === feature.data.surface) : null;
  if (feature?.data.status === 'deprecated' || surface?.data.status === 'deprecated') {
    return notFound();
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <FeatureView owner={owner} repo={repo} feature={featureView} appName={map.config.name} />
    </div>
  );
}
