import 'server-only';
import { personByGithub, type AppMap } from '@appmap/core';
import { github, json } from './github';
import { requirePullsToken } from './tickets';
import { tryDb } from './db/client';
import { repoId } from './db/db';
import { inboxItems } from './db/inbox';
import { agentsRunning } from './db/usage';
import { buildWaitingStrip, type OpenPullState, type WaitingStripView } from './waiting';

const QUERY = `query($owner: String!, $repo: String!) {
  repository(owner: $owner, name: $repo) {
    pullRequests(states: OPEN, first: 50, orderBy: { field: CREATED_AT, direction: ASC }) {
      nodes {
        number title url isDraft createdAt
        commits(last: 1) { nodes { commit { committedDate } } }
        latestReviews(first: 20) { nodes { state submittedAt author { login } } }
      }
    }
  }
}`;

/** The open pull requests with their last commit and latest reviews: one GraphQL call. Read on every view, never cached. */
async function openPullStates(owner: string, repo: string): Promise<OpenPullState[]> {
  // The query reads each pull request's last commit: it needs the Contents permission too.
  const res = await github('/graphql', await requirePullsToken(owner, repo, { contents: 'read' }), { method: 'POST', cache: 'no-store', body: JSON.stringify({ query: QUERY, variables: { owner, repo } }) });
  const body = await json(res, 'Failed to read pull requests');
  if (body.errors?.length) throw new Error(`Failed to read pull requests: ${body.errors[0].message}`);
  return body.data.repository.pullRequests.nodes.map((p: any) => ({
    number: p.number,
    title: p.title,
    url: p.url,
    draft: p.isDraft,
    createdAt: p.createdAt,
    lastCommitAt: p.commits.nodes[0]?.commit.committedDate ?? null,
    reviews: p.latestReviews.nodes.map((r: any) => ({ login: r.author?.login ?? '', state: r.state, at: r.submittedAt })),
  }));
}

/** The strip for the signed-in login. Each source fails on its own: the strip then says what it could not read. */
export async function loadWaitingStrip(owner: string, repo: string, map: AppMap, login: string | undefined): Promise<WaitingStripView> {
  const notes: string[] = [];
  const pulls = openPullStates(owner, repo).catch((error) => {
    console.warn(`Waiting strip of ${owner}/${repo}: ${(error as Error).message}`);
    notes.push('AppMap could not read the open pull requests. The GitHub App needs the Pull requests (read) permission.');
    return null;
  });
  let running: number | null = null;
  const decisions = (async () => {
    const db = await tryDb();
    if (!db) {
      notes.push('Decisions on branches show when AppMap has its database and the GitHub sync.');
      return null;
    }
    const id = await repoId(db, `${owner}/${repo}`);
    // Agents running now come from the plugin's usage events: none without the plugin.
    running = await agentsRunning(db, id).catch(() => null);
    return (await inboxItems(db, id)).map((i) => ({ pr: i.pr, decisionId: i.decisionId, assignee: i.assignee, since: i.since }));
  })().catch(() => null);
  const developerId = map.control.developer;
  const developer = { personId: developerId, login: map.config.people?.find((p) => p.id === developerId)?.github };
  const viewer = { personId: personByGithub(map, login)?.id, login };
  const [p, d] = await Promise.all([pulls, decisions]);
  return buildWaitingStrip({ fullName: `${owner}/${repo}`, pulls: p, decisions: d, viewer, developer, notes, agentsRunning: running || null });
}
