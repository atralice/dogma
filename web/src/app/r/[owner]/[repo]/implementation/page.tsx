import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import ImplementationView from './ImplementationView';

export default async function ImplementationPage({ 
  params 
}: { 
  params: Promise<{ owner: string; repo: string }> 
}) {
  const { owner, repo } = await params;
  const { map, branchView } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  const modules = map.modules.map(z => z.data);

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <ImplementationView owner={owner} repo={repo} modules={modules} />
    </div>
  );
}
