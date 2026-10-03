import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildE2ETabView } from '@/lib/e2e-dashboard';
import { RepoHeader } from '../../../RepoHeader';
import { MapStatusScreen } from '../../../MapStatusScreen';
import E2ETab from '../../../E2ETab';

export default async function SurfaceE2EPage({ params }: { params: Promise<{ owner: string; repo: string; surface: string }> }) {
  const { owner, repo, surface: id } = await params;
  const { map, otherBranch } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={otherBranch} />;
  }

  // Hidden when it is deprecated.
  const view = buildE2ETabView(map, `surface:${id}`);
  if (!view) return notFound();

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <E2ETab owner={owner} repo={repo} view={view} appName={map.config.name} />
    </div>
  );
}
