'use client';

import { useState, type CSSProperties } from 'react';
import type { Decider } from '@appmap/core';
import { Button, LinkButton, Panel, PanelBody, PanelHeader, Text } from '@appmap/ui';
import type { GraphNode, MapGraph } from '@/lib/map-graph';
import {
  claudeCliLink,
  claudeDesktopLink,
  CLI_PROMPT_LIMIT,
  DESKTOP_PROMPT_LIMIT,
  type MapEdit,
} from '@/lib/map-edits';

// Inputs follow the text colour, so they fit any theme without their own palette.
const field: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '6px 8px',
  font: 'inherit',
  color: 'inherit',
  background: 'color-mix(in srgb, currentColor 5%, transparent)',
  border: '1px solid color-mix(in srgb, currentColor 22%, transparent)',
  borderRadius: '4px',
};
const row: CSSProperties = { display: 'flex', flexDirection: 'column', gap: '6px' };

const CONTROL_OPTIONS: Array<{ value: Decider | 'none'; label: string }> = [
  { value: 'none', label: 'Not critical: the developer decides' },
  { value: 'stakeholder', label: 'Critical: the stakeholder decides' },
  { value: 'developer', label: 'Critical: the developer decides' },
  { value: 'off-limits', label: 'Off limits to agents' },
];

/** Edits one node. Saving turns the differences into pending edits; nothing is written anywhere. */
export function EditForm({
  node,
  graph,
  onSave,
  onCancel,
}: {
  node: GraphNode;
  graph: MapGraph;
  onSave: (edits: MapEdit[]) => void;
  onCancel: () => void;
}) {
  const d = node.detail;
  const [values, setValues] = useState({
    title: node.title,
    what: d.what ?? '',
    reach: d.reach ?? '',
    surface: d.surfaceId ?? '',
    control: (d.ownMark ?? 'none') as Decider | 'none',
  });
  const [lists, setLists] = useState({ appears_in: d.appearsIn ?? [], audiences: d.audiences ?? [] });
  const toggle = (k: keyof typeof lists, id: string) =>
    setLists(l => ({ ...l, [k]: l[k].includes(id) ? l[k].filter(x => x !== id) : [...l[k], id] }));
  const set = (k: keyof typeof values) => (e: { target: { value: string } }) => setValues(v => ({ ...v, [k]: e.target.value }));

  const save = () => {
    const edits: MapEdit[] = [];
    const original: Record<'title' | 'what' | 'reach' | 'surface', string> = { title: node.title, what: d.what ?? '', reach: d.reach ?? '', surface: d.surfaceId ?? '' };
    for (const k of ['title', 'what', 'reach', 'surface'] as const) {
      const to = values[k].trim();
      if (to && to !== original[k]) edits.push({ type: 'set', key: node.key, title: node.title, field: k, from: original[k] || undefined, to });
    }
    const originalLists = { appears_in: d.appearsIn ?? [], audiences: d.audiences ?? [] };
    for (const k of ['appears_in', 'audiences'] as const) {
      const to = lists[k].join(', ');
      const from = originalLists[k].join(', ');
      if (to !== from) edits.push({ type: 'set', key: node.key, title: node.title, field: k, from: d[k === 'appears_in' ? 'appearsIn' : 'audiences'] ? from : undefined, to });
    }
    const decides = values.control === 'none' ? null : values.control;
    if (decides !== d.ownMark) edits.push({ type: 'mark', key: node.key, title: node.title, from: d.ownMark, decides });
    onSave(edits);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <label style={row}>
        <Text variant="label">Title</Text>
        <input style={field} value={values.title} onChange={set('title')} />
      </label>
      {node.kind !== 'zone' && (
        <>
          <label style={row}>
            <Text variant="label">What</Text>
            <textarea style={{ ...field, minHeight: '64px', resize: 'vertical' }} value={values.what} onChange={set('what')} />
          </label>
          <label style={row}>
            <Text variant="label">Reach</Text>
            <input style={field} value={values.reach} onChange={set('reach')} placeholder="How a user gets there" />
          </label>
        </>
      )}
      {node.kind === 'feature' && (
        <label style={row}>
          <Text variant="label">Surface</Text>
          <select style={field} value={values.surface} onChange={set('surface')}>
            {graph.surfaceOptions.map(s => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </select>
        </label>
      )}
      {node.kind !== 'zone' &&
        ([
          ['appears_in', 'Appears in', graph.labelOptions.apps],
          ['audiences', 'Seen by', graph.labelOptions.audiences],
        ] as const).map(([k, label, options]) => (
          <fieldset key={k} style={{ ...row, border: 0, padding: 0, margin: 0 }}>
            <legend style={{ marginBottom: '6px', padding: 0 }}><Text variant="label">{label}</Text></legend>
            {options.length === 0 ? (
              <Text variant="small" tone="muted">None declared yet in appmap.yaml.</Text>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
                {options.map(o => (
                  <label key={o.id} style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', cursor: 'pointer' }}>
                    <input type="checkbox" checked={lists[k].includes(o.id)} onChange={() => toggle(k, o.id)} />
                    <Text variant="small">{o.title}</Text>
                  </label>
                ))}
              </div>
            )}
            {node.kind === 'feature' && lists[k].length === 0 && <Text variant="small" tone="muted">Empty: it uses its surface's list.</Text>}
          </fieldset>
        ))}
      <label style={row}>
        <Text variant="label">Control</Text>
        <select style={field} value={values.control} onChange={set('control')}>
          {CONTROL_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {d.control.critical && !d.ownMark && (
          <Text variant="small" tone="muted">It also inherits a mark from its surface or zones. Change that mark on the surface or zone.</Text>
        )}
      </label>
      <div style={{ display: 'flex', gap: '8px' }}>
        <Button size="sm" variant="primary" onClick={save}>Add to changes</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

export function AddAlwaysAsk({ onAdd }: { onAdd: (edit: MapEdit) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim()) return;
    onAdd({ type: 'always-ask', text: text.trim() });
    setText('');
  };
  return (
    <div style={row}>
      <Text variant="label">Add an always-ask item</Text>
      <div style={{ display: 'flex', gap: '8px' }}>
        <input
          style={field}
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && add()}
          placeholder="Agents stop and ask before a change that…"
        />
        <Button size="sm" onClick={add}>Add</Button>
      </div>
    </div>
  );
}

const EDIT_TEXT: Record<string, string> = { title: 'Title', what: 'What', reach: 'Reach', surface: 'Surface', appears_in: 'Appears in', audiences: 'Seen by' };

function editLabel(e: MapEdit): string {
  if (e.type === 'always-ask') return `Always ask: ${e.text}`;
  if (e.type === 'tool') return `${e.verdict === 'grant' ? 'Grant' : 'Revoke'} tool: ${e.name}`;
  if (e.type === 'decision') return `${e.verdict === 'confirm' ? 'Confirm' : 'Reject'} decision: ${e.what}`;
  if (e.type === 'mark') return `${e.title}: ${e.decides ? CONTROL_OPTIONS.find(o => o.value === e.decides)!.label : 'remove critical mark'}`;
  return `${e.title}: ${EDIT_TEXT[e.field]} → ${e.to}`;
}

/** The pending edits and the ways to hand them to an agent. */
export function PendingChanges({
  repo,
  edits,
  prompt,
  onRemove,
  onClear,
}: {
  repo: string;
  edits: MapEdit[];
  prompt: string;
  onRemove: (index: number) => void;
  onClear: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const tooLongForCli = prompt.length > CLI_PROMPT_LIMIT;

  return (
    <Panel>
      <PanelHeader title="Changes" meta={edits.length} actions={<Button size="sm" variant="ghost" onClick={onClear}>Clear</Button>} />
      <PanelBody>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {edits.map((e, i) => (
              <div key={i} style={{ display: 'flex', gap: '8px', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Text variant="small">{editLabel(e)}</Text>
                <button
                  type="button"
                  aria-label="Remove this change"
                  onClick={() => onRemove(i)}
                  style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', opacity: 0.6 }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <Text variant="small" tone="muted">
            The web app does not change the repo. Your agent applies these changes, validates the map and opens a pull request.
          </Text>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {!tooLongForCli && (
              <LinkButton href={claudeCliLink(repo, prompt)} size="sm" variant="primary">Open in Claude Code</LinkButton>
            )}
            {prompt.length <= DESKTOP_PROMPT_LIMIT && (
              <LinkButton href={claudeDesktopLink(prompt)} size="sm">Open in Claude desktop</LinkButton>
            )}
            <Button size="sm" onClick={copy}>{copied ? 'Copied' : 'Copy prompt'}</Button>
          </div>
          <details>
            <summary style={{ cursor: 'pointer' }}><Text variant="small" tone="muted">Show the prompt</Text></summary>
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: '12px', margin: '8px 0 0' }}>{prompt}</pre>
          </details>
        </div>
      </PanelBody>
    </Panel>
  );
}
