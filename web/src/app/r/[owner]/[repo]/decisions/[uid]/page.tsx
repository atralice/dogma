import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildDecisionsView } from '@/lib/glance';
import { branchSha, loadMapAt } from '@/lib/map-service';
import { isBranchName } from '@/lib/branch-name';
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
  // The name goes into a GitHub API path: only a name that git allows. A failed read is "not found", not an error.
  const other = asked && asked !== current && isBranchName(asked) ? asked : undefined;
  let found = other
    ? await branchSha(owner, repo, other, token)
        .then((sha) => (sha ? loadMapAt(owner, repo, token, other, sha).then((b) => view(b.map)) : undefined))
        .catch(() => undefined)
    : undefined;
  let from: string | undefined;
  if (!found) {
    found = await view(map);
    from = other && found ? current : undefined;
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <DecisionPageView owner={owner} repo={repo} uid={uid} found={found} shown={other ?? current} from={from} also={other ? current : undefined} />
    </div>
  );
}
