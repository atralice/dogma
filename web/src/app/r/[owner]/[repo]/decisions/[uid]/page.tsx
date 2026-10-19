import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildDecisionsView } from '@/lib/glance';
import { branchSha, loadMapAt } from '@/lib/map-service';
import { decisionOnBranch } from '@/lib/decision-branch';
import { followUpStates } from '@/lib/follow-ups';
import type { AppMap } from '@appmap/core';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import { DecisionPageView, findDecision } from './DecisionPageView';

/**
 * The page of one decision (#147). Links in prompts and pull requests point here, with `?branch=` for a proposal on a
 * branch (D-145-2). The page reads it from that branch. A branch that merged or was deleted no longer has it: then the
 * page shows it from the map of the window. No other page reads a branch (D-179-1).
 */
export default async function DecisionPage({ params, searchParams }: { params: Promise<{ owner: string; repo: string; uid: string }>; searchParams: Promise<{ branch?: string }> }) {
  const [{ owner, repo, uid }, { branch: asked }] = await Promise.all([params, searchParams]);
  const { map, branch: current, token } = await loadRepoView(owner, repo);
  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} />;

  // Whether the follow-up ticket of an answer is still open comes from GitHub, as on the Decisions page.
  const view = async (m: AppMap) => {
    const urls = m.decisions.flatMap((d) => (d.data.follow_up ? [d.data.follow_up] : []));
    return findDecision(buildDecisionsView(m, urls.length ? await followUpStates(urls, owner, repo, token) : {}).all, uid);
  };
  const where = await decisionOnBranch(
    asked,
    current,
    async (branch) => {
      const sha = await branchSha(owner, repo, branch, token);
      return sha ? view((await loadMapAt(owner, repo, token, branch, sha)).map) : undefined;
    },
    () => view(map),
  );

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <DecisionPageView owner={owner} repo={repo} uid={uid} {...where} />
    </div>
  );
}
