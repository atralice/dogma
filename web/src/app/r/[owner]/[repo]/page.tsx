import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { MapStatusScreen } from './MapStatusScreen';
import { RepoHeader } from './RepoHeader';
import GlanceView from './GlanceView';
import { buildGlance } from '@/lib/glance';
import { loadGlanceHistory } from '@/lib/map-history';

export default async function RepoPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const loaded = await loadRepoView(owner, repo);
  const { map, warnings, otherBranch, token } = loaded;

  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={otherBranch} />;

  const glance = buildGlance(map, warnings);
  // Not awaited: the numbers show at once, and their trends stream in when GitHub answers.
  const history = loadGlanceHistory(owner, repo, token, loaded);

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <GlanceView owner={owner} repo={repo} glance={glance} history={history} />
    </div>
  );
}
