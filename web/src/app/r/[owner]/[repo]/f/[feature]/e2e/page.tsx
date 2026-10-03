import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildFeatureE2EView } from '@/lib/e2e-dashboard';
import { RepoHeader } from '../../../RepoHeader';
import { MapStatusScreen } from '../../../MapStatusScreen';
import FeatureE2ETab from './FeatureE2ETab';

export default async function FeatureE2EPage({ params }: { params: Promise<{ owner: string; repo: string; feature: string }> }) {
  const { owner, repo, feature: featureId } = await params;
  const { map, otherBranch } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={otherBranch} />;
  }

  // Hidden when the feature or its surface is deprecated.
  const feature = buildFeatureE2EView(map, featureId);
  if (!feature) return notFound();

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <FeatureE2ETab owner={owner} repo={repo} feature={feature} appName={map.config.name} />
    </div>
  );
}
