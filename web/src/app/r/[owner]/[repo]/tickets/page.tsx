import { promptsOf, workflowLines } from '@appmap/core';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { openPullsByIssue, openTickets, requireIssuesToken, requirePullsToken } from '@/lib/tickets';
import { ticketContext } from '@/lib/ticket-context';
import type { Ticket, TicketContext, TicketPull } from '@/lib/ticket-prompt';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import TicketsView from './TicketsView';
import { pickTickets, stepIn } from '@/lib/event-actions';

export default async function TicketsPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const { map, branchView } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  // The pull requests do not depend on the issues: read them at the same time. `readPulls` never throws.
  const pullsRead = readPulls(owner, repo);
  // The App mints the issues token apart from the code token; without the Issues permission it refuses (422).
  let token: string | null = null;
  try {
    token = await requireIssuesToken(owner, repo);
  } catch (err) {
    console.warn(`Issues token for ${owner}/${repo}: ${(err as Error).message}`);
  }
  // `null`: no access to the issues. `failed`: GitHub did not answer (rate limit, outage): try again later.
  let tickets: Ticket[] | null | 'failed' = null;
  if (token) {
    try {
      tickets = await openTickets(owner, repo, token);
    } catch (err) {
      console.warn(`Tickets of ${owner}/${repo}: ${(err as Error).message}`);
      tickets = 'failed';
    }
  }
  // `null`: no access to the pull requests, so the page cannot tell which tickets are in progress.
  const pulls = Array.isArray(tickets) ? await pullsRead : {};
  const contexts: Record<number, TicketContext> = Object.fromEntries((Array.isArray(tickets) ? tickets : []).map((t) => [t.number, ticketContext(map, t)]));

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <TicketsView owner={owner} repo={repo} tickets={tickets} contexts={contexts} pulls={pulls} templates={promptsOf(map)} workflow={workflowLines(map.workflow)} events={{ pick: pickTickets, stepIn }} />
    </div>
  );
}

/** A missing permission gives `null`; an outage gives no pull requests, so the tickets still show. */
async function readPulls(owner: string, repo: string): Promise<Record<number, TicketPull> | null> {
  try {
    // The query reads each pull request's closing issues: it needs the Issues permission too.
    return await openPullsByIssue(owner, repo, await requirePullsToken(owner, repo, { issues: 'read' }));
  } catch (err) {
    console.warn(`Pull requests of ${owner}/${repo}: ${(err as Error).message}`);
    // The App refuses (422) a token with a permission it does not have.
    return /\(422\)/.test((err as Error).message) ? null : {};
  }
}
