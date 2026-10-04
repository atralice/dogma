import 'server-only';
import { githubIssueRef } from '@appmap/core';
import { github, repoPath } from './github';

export type FollowUpState = 'open' | 'closed';

/**
 * Open or closed, for each follow-up ticket that is an issue in this repo. The state comes from GitHub, never
 * from the map. Tickets elsewhere, and issues the token cannot read (the GitHub App needs Issues: read), get no
 * state: the page then shows the link only.
 */
export async function followUpStates(urls: readonly string[], owner: string, repo: string, token: string): Promise<Record<string, FollowUpState>> {
  const states: Record<string, FollowUpState> = {};
  await Promise.all(
    [...new Set(urls)].map(async url => {
      const ref = githubIssueRef(url);
      if (!ref || ref.owner.toLowerCase() !== owner.toLowerCase() || ref.repo.toLowerCase() !== repo.toLowerCase()) return;
      try {
        const res = await github(`${repoPath(ref.owner, ref.repo)}/issues/${ref.number}`, token, { next: { revalidate: 60 } } as RequestInit);
        if (res.ok) states[url] = (await res.json()).state === 'closed' ? 'closed' : 'open';
      } catch {}
    })
  );
  return states;
}
