import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildDecisionsView, withFollowUpStates } from '@/lib/glance';
import { followUpStates } from '@/lib/follow-ups';
import { requireRepoToken, requireUser } from '@/lib/auth';
import { personByGithub } from '@appmap/core';
import { RepoHeader } from '../RepoHeader';
import DecisionsView from './DecisionsView';
import { Text } from '@appmap/ui';

export default async function DecisionsPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const { map, otherBranch } = await loadRepoView(owner, repo);

  if (mapStatus(map).kind !== 'ok') {
    return (
      <div>
        <RepoHeader owner={owner} repo={repo} />
        <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
          <Text tone="muted">Map not available</Text>
        </main>
      </div>
    );
  }

  // Who is signed in, so a confirmation names the person who made it.
  const { session, token } = await requireUser();
  const person = personByGithub(map, token?.login);
  const actor = person
    ? { personId: person.id, name: person.name, login: token?.login }
    : { name: session.user?.name ?? token?.login ?? 'Someone', login: token?.login };

  // Whether each follow-up ticket is still open comes from GitHub, not from the map.
  const view = buildDecisionsView(map);
  const urls = view.all.flatMap((d) => (d.followUp ? [d.followUp.url] : []));
  const decisions = urls.length ? withFollowUpStates(view, await followUpStates(urls, owner, repo, await requireRepoToken(owner, repo))) : view;

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <DecisionsView owner={owner} repo={repo} decisions={decisions} actor={actor} today={new Date().toISOString().slice(0, 10)} />
    </div>
  );
}
