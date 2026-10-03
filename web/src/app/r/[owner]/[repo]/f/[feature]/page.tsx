import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import FeatureView from './FeatureView';
import { buildFeatureView } from '@/lib/glance';

export default async function FeaturePage({ 
  params 
}: { 
  params: Promise<{ owner: string; repo: string; feature: string }> 
}) {
  const { owner, repo, feature: featureId } = await params;
  const { map, branchView } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  // Hidden when the feature or its surface is deprecated.
  const featureView = buildFeatureView(map, featureId);
  if (!featureView) {
    return notFound();
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <FeatureView owner={owner} repo={repo} feature={featureView} appName={map.config.name} />
    </div>
  );
}
