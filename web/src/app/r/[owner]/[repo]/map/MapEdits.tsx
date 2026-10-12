'use client';

import { Button, Panel, PanelBody, PanelHeader, Text } from '@appmap/ui';
import type { MapEdit } from '@/lib/map-edits';
import { PromptActions } from '../PromptActions';

/** What a control mark says in the list of changes. */
const CONTROL_LABEL: Record<string, string> = { stakeholder: 'Critical: the stakeholder decides', developer: 'Critical: the developer decides', 'off-limits': 'Off limits to agents' };

function editLabel(e: MapEdit): string {
  if (e.type === 'always-ask') return `Always ask: ${e.text}`;
  if (e.type === 'tool') return `${e.verdict === 'grant' ? 'Grant' : 'Revoke'} tool: ${e.name}`;
  if (e.type === 'answer') return `${e.change ? 'Change' : 'Answer'} ${e.id}: ${e.label}`;
  return `${e.title}: ${e.decides ? CONTROL_LABEL[e.decides] ?? e.decides : 'remove critical mark'}`;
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
          <PromptActions repo={repo} prompt={prompt} />
        </div>
      </PanelBody>
    </Panel>
  );
}
