'use client';

import { useState, useTransition } from 'react';
import { Button, List, ListItem, Panel, PanelBody, PanelHeader, Text, TextInput } from '@appmap/ui';
import type { Decider } from '@appmap/core';
import type { AreaRow } from '@/lib/control-areas';
import { addEdit } from '@/lib/map-edits';
import { plainEdit, type ControlEdit, type ControlRequest } from '@/lib/control-requests';
import type { ControlResult } from '@/lib/control-actions';
import { age } from '@/lib/waiting';

// The stakeholder's changes to who decides what (spec 7, #95): take back, hand off, mark or un-mark critical, and add
// always-ask items. They queue here, then AppMap sends them to the developer as one request.

export type SendControl = (owner: string, repo: string, edits: ControlEdit[]) => Promise<ControlResult>;

export function useControlEdits() {
  const [edits, setEdits] = useState<ControlEdit[]>([]);
  return {
    edits,
    queue: (e: ControlEdit) => setEdits((prev) => addEdit(prev, e) as ControlEdit[]),
    remove: (i: number) => setEdits((prev) => prev.filter((_, j) => j !== i)),
    clear: () => setEdits([]),
  };
}

const mark = (row: AreaRow, decides: Decider | null): ControlEdit => ({
  type: 'mark',
  key: row.subject,
  title: row.title,
  from: row.own,
  decides,
});

/** The buttons for one part or module. Only its own mark changes: a part that is critical through its module shows none. */
export function AreaActions({ row, queued, queue }: { row: AreaRow; queued?: ControlEdit; queue: (e: ControlEdit) => void }) {
  if (queued) return <Text variant="small" tone="accent">{plainEdit(queued)}: queued</Text>;
  if (row.decides === 'off-limits' || row.own === 'off-limits') return null;
  const buttons: Array<[string, ControlEdit]> = [];
  if (row.own === 'stakeholder') {
    buttons.push(['Hand off', mark(row, 'developer')], ['Not critical', mark(row, null)]);
  } else if (!row.hers) {
    buttons.push(['Take back', mark(row, 'stakeholder')]);
    buttons.push(row.own === 'developer' ? ['Not critical', mark(row, null)] : ['Mark critical', mark(row, 'developer')]);
  }
  if (!buttons.length) return null;
  return (
    <span style={{ display: 'inline-flex', gap: '6px' }}>
      {buttons.map(([label, e]) => (
        <Button key={label} size="sm" variant="ghost" onClick={() => queue(e)} aria-label={`${label}: ${row.title}`}>
          {label}
        </Button>
      ))}
    </span>
  );
}

/** A new always-ask item, in her words. */
export function AddAlwaysAsk({ queue }: { queue: (e: ControlEdit) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim()) return;
    queue({ type: 'always-ask', text: text.trim() });
    setText('');
  };
  return (
    <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
      <TextInput
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && add()}
        placeholder="A change that must always wait for you, in your words"
        aria-label="New always-ask item"
        style={{ flex: '1 1 320px' }}
      />
      <Button size="sm" variant="secondary" onClick={add} disabled={!text.trim()}>Add</Button>
    </div>
  );
}

/** Her queued changes, the Send button, and what she already sent that waits for the developer's agent. */
export function YourChanges({ owner, repo, edits, remove, clear, send, pending }: { owner: string; repo: string; edits: ControlEdit[]; remove: (i: number) => void; clear: () => void; send: SendControl; pending: ControlRequest[] | null }) {
  const [result, setResult] = useState<ControlResult | null>(null);
  const [busy, start] = useTransition();
  if (!edits.length && !pending?.length && !result) return null;
  return (
    <Panel style={{ marginBottom: '0', boxShadow: '0 -8px 24px rgba(0,0,0,0.35)' }}>
      <PanelHeader title="Your changes" meta={edits.length || undefined} />
      <PanelBody>
        {edits.length > 0 && (
          <>
            <List aria-label="Your changes to send">
              {edits.map((e, i) => (
                <ListItem key={i} title={plainEdit(e)} meta={<Button size="sm" variant="ghost" onClick={() => remove(i)}>Remove</Button>} />
              ))}
            </List>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap' }}>
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() =>
                  start(async () => {
                    const r = await send(owner, repo, edits);
                    setResult(r);
                    if (r.ok) clear();
                  })
                }
              >
                {busy ? 'Sending…' : 'Send to the developer'}
              </Button>
              <Text variant="small" tone="muted">AppMap records them with your name and the time. They apply to the next agent change after the developer adds them to the map.</Text>
            </div>
          </>
        )}
        {result?.ok === false && <Text as="p" tone="crit" style={{ marginTop: '8px' }}>{result.error}</Text>}
        {result?.ok && <Text as="p" tone="accent" style={{ marginTop: '8px' }}>Sent. The developer sees it at the top of their page.</Text>}
        {pending && pending.length > 0 && (
          <section aria-label="Sent, waiting for the developer" style={{ marginTop: '16px' }}>
            <Text variant="label" as="p" style={{ marginBottom: '6px' }}>Sent, waiting for the developer · {pending.length}</Text>
            {pending.map((p) => (
              <Text key={p.issue} as="p" variant="small">{p.title.replace(/^[^:]*: /, '')} · sent {age(p.at)} ago</Text>
            ))}
          </section>
        )}
      </PanelBody>
    </Panel>
  );
}
