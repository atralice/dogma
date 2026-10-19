import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildFlowView } from '@/lib/flows';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import { FlowView } from '../../GroupView';

export default async function Page({ params }: { params: Promise<{ owner: string; repo: string; flow: string }> }) {
  const { owner, repo, flow: id } = await params;
  const { map } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} />;
  }

  const view = buildFlowView(map, id);
  if (!view) return notFound();

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <FlowView owner={owner} repo={repo} flow={view} appName={map.config.name} />
    </div>
  );
}
