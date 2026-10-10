'use client';

import { Panel, PanelBody, PanelHeader, Tag, Text } from '@appmap/ui';
import type { FeatureChanges as Changes } from '@/lib/db/feature-changes';

const link = { color: 'inherit', textDecoration: 'none' } as const;

/** In flight (open pull requests that touch the feature's modules) and the recent changes to the feature, from the GitHub sync. */
export function FeatureChanges({ owner, repo, changes }: { owner: string; repo: string; changes: Changes | null }) {
  const gh = `https://github.com/${owner}/${repo}`;
  return (
    <Panel style={{ marginBottom: '24px' }}>
      <PanelHeader title="Changes" />
      <PanelBody>
        {changes === null ? (
          <Text tone="muted">AppMap shows the changes to this feature when it has its database and the GitHub sync runs.</Text>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <Text variant="label" as="p" style={{ marginBottom: '4px' }}>In flight{changes.inFlight ? ` · ${changes.inFlight.length}` : ''}</Text>
              {changes.inFlight === null ? (
                <Text tone="muted" variant="small">AppMap could not read the open pull requests.</Text>
              ) : changes.inFlight.length === 0 ? (
                <Text tone="muted" variant="small">No open pull request touches the modules of this feature.</Text>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {changes.inFlight.map((p) => (
                    <a key={p.number} href={`${gh}/pull/${p.number}`} target="_blank" rel="noreferrer" style={link} title={p.direct ? 'It changes the files of this feature' : 'It changes files in a module of this feature'}>
                      <Tag tone={p.draft ? 'neutral' : 'pending'}>#{p.number} {p.draft ? 'draft' : 'open'}{p.direct ? '' : ' · module'}</Tag>
                    </a>
                  ))}
                </div>
              )}
            </div>
            <div>
              <Text variant="label" as="p" style={{ marginBottom: '4px' }}>Changed since {changes.since.slice(0, 10)} · {changes.recent.length}</Text>
              {changes.recent.length === 0 && <Text tone="muted" variant="small">No change to the files of this feature.</Text>}
              {changes.recent.map((c) => (
                <div key={`${c.kind}:${c.ref}`} style={{ display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap', paddingBlock: '2px' }}>
                  <a href={c.kind === 'pr' ? `${gh}/pull/${c.ref}` : `${gh}/commit/${c.ref}`} target="_blank" rel="noreferrer" style={link}>
                    <Text variant="data">{c.kind === 'pr' ? `#${c.ref}` : c.ref.slice(0, 7)}</Text>
                  </a>
                  <Text variant="small" tone="muted">{c.at.slice(0, 10)}{c.author ? ` · ${c.author}` : ''}</Text>
                  {c.proof ? <Tag tone="confirmed">proof</Tag> : <Tag tone="crit">no proof attached</Tag>}
                </div>
              ))}
            </div>
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}
