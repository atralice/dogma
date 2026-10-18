import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { requireUser } from '@/lib/auth';
import { mapStatus } from '@/lib/map-status';
import { buildFlowView } from '@/lib/flows';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import { FlowView } from '../../GroupView';

export default async function Page({ params }: { params: Promise<{ owner: string; repo: string; flow: string }> }) {
  const { owner, repo, flow: id } = await params;
  const [{ map, branchView }, { token: user }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  const view = buildFlowView(map, id);
  if (!view) return notFound();

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} invited={!!user?.invited} />
      <FlowView owner={owner} repo={repo} flow={view} appName={map.config.name} />
    </div>
  );
}
