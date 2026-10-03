'use client';

import { useState } from 'react';
import { ModeSwitch, Panel, PanelBody, PanelHeader, Text } from '@appmap/ui';
import type { DecisionsView as DecisionsViewModel } from '@/lib/glance';
import { MAP_VIEWS, type MapViewKind } from '@/lib/map-graph';
import { buildEditPrompt, type EditActor } from '@/lib/map-edits';
import { usePendingEdits } from '../usePendingEdits';
import { PendingChanges } from '../map/MapEdits';
import { DecisionItem, type AnswerHandler } from '../DecisionItem';

interface Props {
  owner: string;
  repo: string;
  decisions: DecisionsViewModel;
  actor: EditActor | null;
  today: string;
}

const VIEW_IDS = MAP_VIEWS.map((v) => v.id);
const VIEW_HINT: Record<MapViewKind, string> = {
  product: 'Grouped by surface, like the Map. Code areas and whole-app decisions have their own groups.',
  app: 'Grouped by the app each decision applies to.',
  audience: 'Grouped by the kind of user each decision affects.',
};

export default function DecisionsView({ owner, repo, decisions, actor, today }: Props) {
  const [view, setView] = useState<MapViewKind>('product');
  const byUid = new Map(decisions.all.map((d) => [d.uid, d]));
  // An answer leaves the draft when the map shows it: the question is answered, or the old answer was replaced.
  const { edits, add, remove, clear } = usePendingEdits(owner, repo, (e) =>
    e.type === 'answer' && (e.change ? !byUid.has(e.uid) : byUid.get(e.uid)?.state === 'answered')
  );
  const queued = new Set(edits.flatMap((e) => (e.type === 'answer' ? [e.uid] : [])));
  const answer = (uid: string): AnswerHandler => (value, label, why, change) => {
    const d = byUid.get(uid)!;
    add({ type: 'answer', uid, id: d.id, title: d.title, value, label, why, change });
  };

  const waiting = decisions.all.filter((d) => d.state !== 'answered');
  const mine = waiting.filter((d) => actor?.personId && d.assignee?.id === actor.personId);
  const others = waiting.filter((d) => !mine.includes(d));
  const answered = decisions.all.length - waiting.length;

  return (
    <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>Decisions</Text>
      <Text tone="muted" as="p" style={{ marginBottom: '24px' }}>
        {answered} answered, {waiting.length} open. Each decision is a question with an answer. A new answer never edits an old one: it replaces it, and the old one stays in the history.
      </Text>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 600px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {mine.length > 0 && (
            <Panel>
              <PanelHeader title="Waiting for you" meta={mine.length} />
              <PanelBody>
                <Text variant="small" tone="muted" as="p" style={{ marginBottom: '4px' }}>
                  Open a question to answer it. A suggested answer is only a suggestion until you choose.
                </Text>
                {mine.map((d) => (
                  <DecisionItem key={d.uid} d={d} history={d.history} onAnswer={answer(d.uid)} queued={queued.has(d.uid)} mine />
                ))}
              </PanelBody>
            </Panel>
          )}
          {others.length > 0 && (
            <Panel>
              <PanelHeader title="Waiting for others" meta={others.length} />
              <PanelBody>
                {others.map((d) => (
                  <DecisionItem key={d.uid} d={d} history={d.history} queued={queued.has(d.uid)} />
                ))}
              </PanelBody>
            </Panel>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <ModeSwitch<MapViewKind> value={view} onChange={setView} modes={VIEW_IDS} aria-label="Group decisions by" />
            <Text variant="small" tone="muted">{VIEW_HINT[view]}</Text>
          </div>

          {decisions.groups[view].map((g) => (
            <Panel key={g.key}>
              <PanelHeader title={g.title} meta={g.decisions.length} />
              <PanelBody>
                {g.decisions.map((d) => (
                  <DecisionItem key={d.uid} d={d} history={d.history} onAnswer={answer(d.uid)} queued={queued.has(d.uid)} showScope={g.kind !== 'zone' && g.kind !== 'whole'} mine={!!actor?.personId && d.assignee?.id === actor.personId} />
                ))}
              </PanelBody>
            </Panel>
          ))}
          {decisions.all.length === 0 && <Text tone="muted">No decision recorded</Text>}
        </div>

        {edits.length > 0 && (
          <aside style={{ flex: '0 1 360px', minWidth: '280px', position: 'sticky', top: '16px' }}>
            <PendingChanges repo={`${owner}/${repo}`} edits={edits} prompt={buildEditPrompt(`${owner}/${repo}`, edits, actor, today)} onRemove={remove} onClear={clear} />
          </aside>
        )}
      </div>
    </main>
  );
}
