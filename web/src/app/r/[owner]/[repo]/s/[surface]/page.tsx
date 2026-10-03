import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import SurfaceView from './SurfaceView';
import { buildSurfaceView } from '@/lib/glance';

export default async function SurfacePage({ 
  params 
}: { 
  params: Promise<{ owner: string; repo: string; surface: string }> 
}) {
  const { owner, repo, surface: surfaceId } = await params;
  const { map, otherBranch } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={otherBranch} />;
  }

  const surfaceView = buildSurfaceView(map, surfaceId);
  if (!surfaceView) {
    return notFound();
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <SurfaceView owner={owner} repo={repo} surface={surfaceView} appName={map.config.name} />
    </div>
  );
}
