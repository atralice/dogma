'use client';

import { Panel, PanelBody, PanelHeader, Tag, Text } from '@appmap/ui';
import type { BranchDecisions } from '@/lib/branch-inbox';
import { DecisionItem } from '../DecisionItem';
import { BranchAnswerForm, PostedLine, SendToAgent, type AnswerAction } from '../BranchAnswer';
import { GitHubLink, useInvited } from '../RepoLinks';

const link = { color: 'inherit' } as const;

/**
 * The decisions inbox (spec 5g): the proposals and open questions of every open branch, each with its branch and pull
 * request, so nobody opens a branch to find them. `null`: the open pull requests could not be read.
 */
export function BranchInbox({ owner, repo, inbox, personId, answer }: { owner: string; repo: string; inbox: BranchDecisions[] | null; personId?: string; answer?: AnswerAction }) {
  // An invited person sees no branch names and no prompts for an agent (D-172-1).
  const invited = useInvited();
  const count = inbox?.reduce((n, g) => n + g.decisions.length, 0) ?? 0;
  return (
    <Panel>
      <PanelHeader title="Open on branches" meta={inbox ? count : undefined} />
      <PanelBody>
        {inbox === null ? (
          <Text variant="small" tone="muted">AppMap could not read the open pull requests. Open a branch to see its decisions.</Text>
        ) : inbox.length === 0 ? (
          <Text variant="small" tone="muted">No open pull request adds a decision that waits for an answer.</Text>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {inbox.map((g) => (
              <section key={g.pr} aria-label={`Pull request #${g.pr}`}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <GitHubLink href={g.url} style={link}><Text variant="data">#{g.pr}</Text></GitHubLink>
                  {g.title && <Text style={{ fontWeight: 600 }}>{g.title}</Text>}
                  {!invited && (
                    <a href={`/r/${owner}/${repo}/decisions?branch=${encodeURIComponent(g.branch)}`} style={{ ...link, textDecoration: 'none' }} title="Open the map of this branch">
                      <Tag>{g.branch}</Tag>
                    </a>
                  )}
                </div>
                {g.decisions.map((d) => {
                  const mine = !!personId && d.assignee?.id === personId;
                  return (
                    <div key={d.uid}>
                      <DecisionItem d={d} mine={mine} branch={g.branch} />
                      <div style={{ paddingLeft: '52px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <Text variant="small" tone="faint">Waiting since {d.since.slice(0, 10)}</Text>
                        {d.posted ? <PostedLine d={d} /> : mine && answer && <BranchAnswerForm owner={owner} repo={repo} pr={g.pr} d={d} answer={answer} />}
                      </div>
                    </div>
                  );
                })}
                {g.afterReview && !invited && (
                  <div style={{ paddingLeft: '52px', marginTop: '8px' }}>
                    <Text variant="small" tone="muted" as="p" style={{ marginBottom: '6px' }}>Answers wait for the agent. Send the after-review prompt to your agent: it writes them into the decision files on the branch.</Text>
                    <SendToAgent repo={`${owner}/${repo}`} prompt={g.afterReview} />
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}
