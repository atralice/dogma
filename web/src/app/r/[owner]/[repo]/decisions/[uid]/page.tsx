import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildDecisionsView } from '@/lib/glance';
import { branchSha } from '@/lib/branches';
import { loadMapAt } from '@/lib/map-service';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import { DecisionPageView, findDecision } from './DecisionPageView';

/**
 * The page of one decision (#147). Links in prompts and pull requests point here, with `?branch=` for a proposal on a
 * branch. A branch that merged or was deleted no longer has it: then the page shows it from the default branch.
 */
export default async function DecisionPage({ params }: { params: Promise<{ owner: string; repo: string; uid: string }> }) {
  const { owner, repo, uid } = await params;
  const { map, branchView, token } = await loadRepoView(owner, repo);
  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;

  const { current, defaultBranch } = branchView;
  let found = findDecision(buildDecisionsView(map, {}).all, uid);
  let from: string | undefined;
  if (!found && current !== defaultBranch) {
    const base = await loadMapAt(owner, repo, token, defaultBranch, await branchSha(owner, repo, defaultBranch, token));
    found = findDecision(buildDecisionsView(base.map, {}).all, uid);
    from = found && defaultBranch;
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <DecisionPageView owner={owner} repo={repo} uid={uid} found={found} shown={current} from={from} also={current !== defaultBranch ? defaultBranch : undefined} />
    </div>
  );
}
