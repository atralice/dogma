'use client';

import { useState } from 'react';
import type { Decider } from '@appmap/core';
import { Button, LinkButton, Panel, PanelBody, PanelHeader, Text, Field, TextInput, TextArea, Select, CheckboxGroup, CopyButton } from '@appmap/ui';
import type { GraphNode, MapGraph } from '@/lib/map-graph';
import {
  claudeCliLink,
  claudeDesktopLink,
  CLI_PROMPT_LIMIT,
  DESKTOP_PROMPT_LIMIT,
  type MapEdit,
} from '@/lib/map-edits';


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
      <Field label="Title">{(p) => <TextInput {...p} value={values.title} onChange={set('title')} />}</Field>
      {node.kind !== 'zone' && (
        <>
          <Field label="What">{(p) => <TextArea {...p} value={values.what} onChange={set('what')} />}</Field>
          <Field label="Reach">{(p) => <TextInput {...p} value={values.reach} onChange={set('reach')} placeholder="How a user gets there" />}</Field>
        </>
      )}
      {node.kind === 'feature' && (
        <Field label="Surface">
          {(p) => <Select {...p} value={values.surface} onChange={set('surface')} options={graph.surfaceOptions.map(s => ({ value: s.id, label: s.title }))} />}
        </Field>
      )}
      {node.kind !== 'zone' &&
        ([
          ['appears_in', 'Appears in', graph.labelOptions.apps],
          ['audiences', 'Seen by', graph.labelOptions.audiences],
        ] as const).map(([k, label, options]) => (
          <CheckboxGroup
            key={k}
            legend={label}
            options={options.map(o => ({ value: o.id, label: o.title }))}
            value={lists[k]}
            onChange={(v) => setLists(l => ({ ...l, [k]: v }))}
          >
            {options.length === 0 && <Text variant="small" tone="muted">None declared yet in appmap.yaml.</Text>}
            {node.kind === 'feature' && lists[k].length === 0 && <Text variant="small" tone="muted">Empty: it uses its surface's list.</Text>}
          </CheckboxGroup>
        ))}
      <Field
        label="Control"
        hint={d.control.critical && !d.ownMark ? 'It also inherits a mark from its surface or zones. Change that mark on the surface or zone.' : undefined}
      >
        {(p) => <Select {...p} value={values.control} onChange={set('control')} options={CONTROL_OPTIONS} />}
      </Field>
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
    <Field label="Add an always-ask item">
      {(p) => (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <TextInput
            {...p}
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && add()}
            placeholder="Agents stop and ask before a change that…"
          />
          <Button size="sm" onClick={add}>Add</Button>
        </div>
      )}
    </Field>
  );
}

const EDIT_TEXT: Record<string, string> = { title: 'Title', what: 'What', reach: 'Reach', surface: 'Surface', appears_in: 'Appears in', audiences: 'Seen by' };

function editLabel(e: MapEdit): string {
  if (e.type === 'always-ask') return `Always ask: ${e.text}`;
  if (e.type === 'tool') return `${e.verdict === 'grant' ? 'Grant' : 'Revoke'} tool: ${e.name}`;
  if (e.type === 'answer') return `${e.change ? 'Change' : 'Answer'} ${e.id}: ${e.label}`;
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
                <Button size="sm" variant="ghost" aria-label="Remove this change" onClick={() => onRemove(i)}>✕</Button>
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
            <CopyButton text={prompt} label="Copy prompt" size="sm" />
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
