import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { openTickets, requireIssuesToken } from '@/lib/tickets';
import { ticketContext } from '@/lib/ticket-context';
import type { Ticket, TicketContext } from '@/lib/ticket-prompt';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import TicketsView from './TicketsView';

export default async function TicketsPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const { map, otherBranch } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={otherBranch} />;
  }

  // The App mints the issues token apart from the code token; without the Issues permission it refuses (422).
  let tickets: Ticket[] | null = null;
  try {
    tickets = await openTickets(owner, repo, await requireIssuesToken(owner, repo));
  } catch (err) {
    console.warn(`Tickets of ${owner}/${repo}: ${(err as Error).message}`);
  }
  const contexts: Record<number, TicketContext> = Object.fromEntries((tickets ?? []).map((t) => [t.number, ticketContext(map, t)]));

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <TicketsView owner={owner} repo={repo} tickets={tickets} contexts={contexts} />
    </div>
  );
}
