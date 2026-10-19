import 'server-only';
import { github, json } from './github';
import { requirePullsToken } from './tickets';
import { reviewsFor, type OpenPullState, type Reviews } from './waiting';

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

/** The pull requests that wait for the review of the developer, signed in as `login`. A note says when GitHub cannot be read. */
export async function loadReviews(owner: string, repo: string, login: string): Promise<Reviews> {
  try {
    return { reviews: reviewsFor(await openPullStates(owner, repo), login), notes: [] };
  } catch (error) {
    console.warn(`Reviews of ${owner}/${repo}: ${(error as Error).message}`);
    return { reviews: [], notes: ['AppMap could not read the open pull requests. The GitHub App needs the Pull requests (read) permission.'] };
  }
}
