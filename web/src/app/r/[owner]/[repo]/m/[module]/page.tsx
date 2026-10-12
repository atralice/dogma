import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import ModuleView from './ModuleView';
import { buildModuleView } from '@/lib/glance';

export default async function ModulePage({ 
  params 
}: { 
  params: Promise<{ owner: string; repo: string; module: string }> 
}) {
  const { owner, repo, module: moduleId } = await params;
  const { map, branchView } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  const moduleView = buildModuleView(map, moduleId);
  if (!moduleView) {
    return notFound();
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <ModuleView owner={owner} repo={repo} module={moduleView} appName={map.config.name} />
    </div>
  );
}
