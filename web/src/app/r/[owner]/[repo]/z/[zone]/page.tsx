import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../../RepoHeader';
import ZoneView from './ZoneView';
import { buildZoneView } from '@/lib/glance';

export default async function ZonePage({ 
  params 
}: { 
  params: Promise<{ owner: string; repo: string; zone: string }> 
}) {
  const { owner, repo, zone: zoneId } = await params;
  const { map, otherBranch } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return notFound();
  }

  const zoneView = buildZoneView(map, zoneId);
  if (!zoneView) {
    return notFound();
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <ZoneView owner={owner} repo={repo} zone={zoneView} appName={map.config.name} />
    </div>
  );
}
