'use client';

import { useState } from 'react';
import { Button, Panel, PanelBody, PanelHeader, Tag, Text } from '@appmap/ui';
import type { DecisionView, DecisionsView as DecisionsViewModel } from '@/lib/glance';
import { buildEditPrompt, type EditActor } from '@/lib/map-edits';
import { usePendingEdits } from '../usePendingEdits';
import { PendingChanges } from '../map/MapEdits';

interface Props {
  owner: string;
  repo: string;
  decisions: DecisionsViewModel;
  actor: EditActor | null;
  today: string;
}

function DecisionBody({ d, scopeTitle }: { d: DecisionView; scopeTitle?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <Text>{d.what}</Text>
      {d.why && <Text variant="small" tone="muted">Why: {d.why}</Text>}
      {d.said && <Text variant="small" tone="muted">In their words ({d.said.lang}): “{d.said.text}”</Text>}
      <Text variant="small" tone="faint">
        {d.byline}
        {scopeTitle && ` · ${scopeTitle}`}
      </Text>
    </div>
  );
}

function ProposedRow({ d, onVerdict }: { d: DecisionView & { scopeTitle: string }; onVerdict: (verdict: 'confirm' | 'reject', why?: string) => void }) {
  const [why, setWhy] = useState('');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingBlock: '12px', borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)' }}>
      <DecisionBody d={d} scopeTitle={d.scopeTitle} />
      <input
        value={why}
        onChange={(e) => setWhy(e.target.value)}
        placeholder="Your reason, in your words (optional)"
        style={{ font: 'inherit', color: 'inherit', padding: '6px 8px', background: 'color-mix(in srgb, currentColor 5%, transparent)', border: '1px solid color-mix(in srgb, currentColor 22%, transparent)', borderRadius: '4px' }}
      />
      <div style={{ display: 'flex', gap: '8px' }}>
        <Button size="sm" variant="primary" onClick={() => onVerdict('confirm', why.trim() || undefined)}>Confirm</Button>
        <Button size="sm" variant="ghost" onClick={() => onVerdict('reject')}>Reject</Button>
      </div>
    </div>
  );
}

export default function DecisionsView({ owner, repo, decisions, actor, today }: Props) {
  const proposedIds = new Set(decisions.proposed.map((d) => d.id));
  // A confirmed or rejected proposal leaves the proposed list when the agent's change lands.
  const { edits, add, remove, clear } = usePendingEdits(owner, repo, (e) => e.type === 'decision' && !proposedIds.has(e.id));
  const queued = new Set(edits.flatMap((e) => (e.type === 'decision' ? [e.id] : [])));
  const waiting = decisions.proposed.filter((d) => !queued.has(d.id));

  return (
    <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>Decisions</Text>
      <Text tone="muted" as="p" style={{ marginBottom: '24px' }}>
        What people decided, with who and when. A new decision never edits an old one: it replaces it, and the old one stays in its history.
      </Text>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {waiting.length > 0 && (
            <Panel>
              <PanelHeader title="Waiting for a person" meta={waiting.length} />
              <PanelBody>
                <Text variant="small" tone="muted" as="p">
                  An agent proposed these. They are not rules until a person confirms them. Agents ask before they rely on them.
                </Text>
                {waiting.map((d) => (
                  <ProposedRow key={d.id} d={d} onVerdict={(verdict, why) => add({ type: 'decision', id: d.id, what: d.what, verdict, why })} />
                ))}
              </PanelBody>
            </Panel>
          )}

          <Panel>
            <PanelHeader title="Current decisions" meta={decisions.current.length} />
            <PanelBody>
              {decisions.current.length === 0 ? (
                <Text tone="muted">No decision recorded</Text>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {decisions.current.map((d) => (
                    <div key={d.id} style={{ paddingBlock: '12px', borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)' }}>
                      <DecisionBody d={d} scopeTitle={d.scopeTitle} />
                      {d.history.length > 0 && (
                        <details style={{ marginTop: '8px' }}>
                          <summary style={{ cursor: 'pointer' }}>
                            <Text variant="small" tone="muted">Replaces {d.history.length} earlier {d.history.length === 1 ? 'decision' : 'decisions'}</Text>
                          </summary>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px', paddingLeft: '12px', opacity: 0.75 }}>
                            {[...d.history].reverse().map((old) => (
                              <div key={old.id} style={{ display: 'flex', gap: '8px', alignItems: 'baseline' }}>
                                <Tag>replaced</Tag>
                                <DecisionBody d={old} />
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>
        </div>

        <aside style={{ flex: '0 1 360px', minWidth: '280px' }}>
          {edits.length > 0 && (
            <PendingChanges repo={`${owner}/${repo}`} edits={edits} prompt={buildEditPrompt(`${owner}/${repo}`, edits, actor, today)} onRemove={remove} onClear={clear} />
          )}
        </aside>
      </div>
    </main>
  );
}
