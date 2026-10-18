import { loadRepoView } from '@/lib/repo-view';
import { requireUser } from '@/lib/auth';
import { mapStatus } from '@/lib/map-status';
import { buildDecisionsView } from '@/lib/glance';
import { branchSha } from '@/lib/branches';
import { loadMapAt } from '@/lib/map-service';
import { followUpStates } from '@/lib/follow-ups';
import type { AppMap } from '@appmap/core';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import { DecisionPageView, findDecision } from './DecisionPageView';

/**
 * The page of one decision (#147). Links in prompts and pull requests point here, with `?branch=` for a proposal on a
 * branch. A branch that merged or was deleted no longer has it: then the page shows it from the default branch.
 */
export default async function DecisionPage({ params }: { params: Promise<{ owner: string; repo: string; uid: string }> }) {
  const { owner, repo, uid } = await params;
  const [{ map, branchView, token }, { token: user }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);
  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;

  const { current, defaultBranch } = branchView;
  // Whether the follow-up ticket of an answer is still open comes from GitHub, as on the Decisions page.
  const view = async (m: AppMap) => {
    const urls = m.decisions.flatMap((d) => (d.data.follow_up ? [d.data.follow_up] : []));
    return findDecision(buildDecisionsView(m, urls.length ? await followUpStates(urls, owner, repo, token) : {}).all, uid);
  };
  let found = await view(map);
  let from: string | undefined;
  if (!found && current !== defaultBranch) {
    // The same read as the branch diff of loadRepoView, cached by commit. A failed read is "not found", not an error.
    found = await loadMapAt(owner, repo, token, defaultBranch, await branchSha(owner, repo, defaultBranch, token))
      .then((base) => view(base.map))
      .catch(() => undefined);
    from = found && defaultBranch;
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} invited={!!user?.invited} />
      <DecisionPageView owner={owner} repo={repo} uid={uid} found={found} shown={current} from={from} also={current !== defaultBranch ? defaultBranch : undefined} />
    </div>
  );
}
