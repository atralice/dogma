import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildDecisionsView } from '@/lib/glance';
import { followUpStates } from '@/lib/follow-ups';
import { requireUser } from '@/lib/auth';
import { signedInPerson } from '@/lib/signed-in-person';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import DecisionsView from './DecisionsView';
import { loadBranchInbox } from '@/lib/inbox-service';
import { answerOnBranch } from '@/lib/answer-actions';

export default async function DecisionsPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map, branchView, token: repoToken }, { session, token }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  const person = signedInPerson(map, token);
  const actor = person
    ? { personId: person.id, name: person.name, login: token?.login }
    : { name: session.user?.name ?? token?.login ?? 'Someone', login: token?.login };

  // Whether each follow-up ticket is still open comes from GitHub, not from the map.
  const urls = map.decisions.flatMap((d) => (d.data.follow_up ? [d.data.follow_up] : []));
  const [states, inbox] = await Promise.all([urls.length ? followUpStates(urls, owner, repo, repoToken) : {}, loadBranchInbox(owner, repo)]);
  const decisions = buildDecisionsView(map, states);

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} invited={!!token?.invited} />
      <DecisionsView owner={owner} repo={repo} decisions={decisions} actor={actor} today={new Date().toISOString().slice(0, 10)} inbox={inbox} answerOnBranch={answerOnBranch} />
    </div>
  );
}
