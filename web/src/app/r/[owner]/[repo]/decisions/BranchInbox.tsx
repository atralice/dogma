'use client';

import { Panel, PanelBody, PanelHeader, Tag, Text } from '@appmap/ui';
import type { BranchDecisions } from '@/lib/branch-inbox';
import { DecisionItem } from '../DecisionItem';

const link = { color: 'inherit' } as const;

/**
 * The decisions inbox (spec 5g): the proposals and open questions of every open branch, each with its branch and pull
 * request, so nobody opens a branch to find them. `null`: no database, so no inbox.
 */
export function BranchInbox({ owner, repo, inbox, personId }: { owner: string; repo: string; inbox: BranchDecisions[] | null; personId?: string }) {
  const count = inbox?.reduce((n, g) => n + g.decisions.length, 0) ?? 0;
  return (
    <Panel>
      <PanelHeader title="Open on branches" meta={inbox ? count : undefined} />
      <PanelBody>
        {inbox === null ? (
          <Text variant="small" tone="muted">The inbox across branches needs the AppMap database and the GitHub sync. Until then, open a branch to see its decisions.</Text>
        ) : inbox.length === 0 ? (
          <Text variant="small" tone="muted">No open pull request adds a decision that waits for an answer.</Text>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {inbox.map((g) => (
              <section key={g.pr} aria-label={`Pull request #${g.pr}`}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <a href={g.url} target="_blank" rel="noreferrer" style={link}><Text variant="data">#{g.pr}</Text></a>
                  {g.title && <Text style={{ fontWeight: 600 }}>{g.title}</Text>}
                  <a href={`/r/${owner}/${repo}/decisions?branch=${encodeURIComponent(g.branch)}`} style={{ ...link, textDecoration: 'none' }} title="Open the map of this branch">
                    <Tag>{g.branch}</Tag>
                  </a>
                </div>
                {g.decisions.map((d) => (
                  <div key={d.uid}>
                    <DecisionItem d={d} mine={!!personId && d.assignee?.id === personId} />
                    <Text variant="small" tone="faint" style={{ paddingLeft: '52px' }}>Waiting since {d.since.slice(0, 10)}</Text>
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}
