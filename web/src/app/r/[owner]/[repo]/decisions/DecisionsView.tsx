'use client';

import { useState } from 'react';
import { ModeSwitch, Panel, PanelBody, PanelHeader, Text } from '@appmap/ui';
import type { DecisionsView as DecisionsViewModel } from '@/lib/glance';
import { MAP_VIEWS, type MapViewKind } from '@/lib/glance';
import { buildEditPrompt, type EditActor } from '@/lib/map-edits';
import { usePendingEdits } from '../usePendingEdits';
import { PendingChanges } from '../map/MapEdits';
import { useInvited } from '../RepoLinks';
import { DecisionItem, type AnswerHandler } from '../DecisionItem';
import { BranchInbox } from './BranchInbox';
import type { AnswerAction } from '../BranchAnswer';
import type { BranchDecisions } from '@/lib/branch-inbox';

interface Props {
  owner: string;
  repo: string;
  decisions: DecisionsViewModel;
  actor: EditActor | null;
  today: string;
  /** The decisions inbox across open branches. Null: no database. Left out (the local preview): no panel. */
  inbox?: BranchDecisions[] | null;
  /** Posts an answer on a branch. Left out: the inbox is read only. */
  answerOnBranch?: AnswerAction;
}

const VIEW_HINT: Record<MapViewKind, string> = {
  surfaces: 'Grouped by surface, like the Map. Code areas and whole-app decisions have their own groups.',
  flows: 'Grouped by the flows of the features each decision applies to.',
  roles: 'Grouped by the role (kind of user) each decision affects.',
  apps: 'Grouped by the app each decision applies to.',
};

export default function DecisionsView({ owner, repo, decisions, actor, today, inbox, answerOnBranch }: Props) {
  // An invited person has no agent: they answer on a branch, where AppMap posts the answer (D-172-1), and get no prompts.
  const invited = useInvited();
  const [view, setView] = useState<MapViewKind>('surfaces');
  const byUid = new Map(decisions.all.map((d) => [d.uid, d]));
  // An answer leaves the draft when the map shows it: the question is answered, or the old answer was replaced.
  const { edits, add, remove, clear } = usePendingEdits(owner, repo, (e) =>
    e.type === 'answer' && (e.change ? !byUid.has(e.uid) : byUid.get(e.uid)?.state === 'answered')
  );
  const queued = new Set(edits.flatMap((e) => (e.type === 'answer' ? [e.uid] : [])));
  const answer = (uid: string): AnswerHandler | undefined => invited ? undefined : (value, label, why, change) => {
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
          {inbox !== undefined && <BranchInbox owner={owner} repo={repo} inbox={inbox} personId={actor?.personId} answer={answerOnBranch} />}
          {mine.length > 0 && !invited && (
            <Panel>
              <PanelHeader title="Waiting for you" meta={mine.length} />
              <PanelBody>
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
            <ModeSwitch<MapViewKind> value={view} onChange={setView} modes={MAP_VIEWS} aria-label="Group decisions by" />
            <Text variant="small" tone="muted">{VIEW_HINT[view]}</Text>
          </div>

          {decisions.groups[view].map((g) => (
            <Panel key={g.key}>
              <PanelHeader title={g.title} meta={g.uids.length} />
              <PanelBody>
                {g.uids.map((uid) => byUid.get(uid)!).map((d) => (
                  <DecisionItem key={d.uid} d={d} history={d.history} onAnswer={answer(d.uid)} queued={queued.has(d.uid)} showScope={g.kind !== 'module' && g.kind !== 'whole'} mine={!!actor?.personId && d.assignee?.id === actor.personId} />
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
