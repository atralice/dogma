import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildRoleView } from '@/lib/flows';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import { RoleView } from '../../GroupView';

export default async function Page({ params }: { params: Promise<{ owner: string; repo: string; role: string }> }) {
  const { owner, repo, role: id } = await params;
  const { map, branchView } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  const view = buildRoleView(map, id);
  if (!view) return notFound();

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <RoleView owner={owner} repo={repo} role={view} appName={map.config.name} />
    </div>
  );
}
