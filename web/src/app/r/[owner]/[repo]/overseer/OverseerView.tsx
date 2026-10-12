'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { CriticalMark, List, ListItem, Panel, PanelBody, PanelHeader, Tag, Text } from '@appmap/ui';
import type { AreaRow, OverseerView as OverseerViewType } from '@/lib/overseer';
import type { DashboardView } from '@/lib/dashboard-service';
import { Dashboard } from '../Dashboard';
import type { AnswerAction } from '../BranchAnswer';
import type { ControlEdit, ControlRequest } from '@/lib/control-requests';
import { AddAlwaysAsk, AreaActions, useControlEdits, YourChanges, type SendControl } from './ControlEdits';

// The stakeholder's overseer view (spec 7): what waits on her and what changed, her decisions, every module and part with
// who controls it, and her always-ask items. Plain names only: no code, no diffs and no file paths.

interface Props {
  owner: string;
  repo: string;
  view: OverseerViewType;
  /** The signed-in person is the stakeholder: the page says "you" and "your". */
  isStakeholder: boolean;
  /** Null: no dashboard (the local preview). */
  dashboard: Promise<DashboardView | null> | null;
  answer?: AnswerAction;
  /** Set for the stakeholder: send her control changes (#95). */
  send?: SendControl;
  /** What she sent that waits for the developer's agent. Null: unknown (no GitHub App). */
  pending?: ControlRequest[] | null;
}

interface Editing {
  edits: ControlEdit[];
  queue: (e: ControlEdit) => void;
}

function Controller({ row, editing }: { row: AreaRow; editing?: Editing }) {
  return (
    <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {editing && <AreaActions row={row} queue={editing.queue} queued={editing.edits.find((e) => e.type === 'mark' && e.key === row.subject)} />}
      {row.critical ? <CriticalMark /> : <Text variant="small" tone="faint">Not critical</Text>}
      <Tag tone={row.decides === 'off-limits' ? 'crit' : row.hers ? 'accent' : 'neutral'}>
        {row.decides === 'off-limits' ? row.controller : `${row.controller} decides`}
      </Tag>
    </span>
  );
}

function AreaList({ label, rows, editing }: { label: string; rows: AreaRow[]; editing?: Editing }) {
  return (
    <List aria-label={label}>
      {rows.map((r) => (
        <ListItem key={r.subject} title={r.title} sub={r.marked} meta={<Controller row={r} editing={editing} />} />
      ))}
    </List>
  );
}

export default function OverseerView({ owner, repo, view, isStakeholder, dashboard, answer, send, pending = null }: Props) {
  const { edits, queue, remove, clear } = useControlEdits();
  const editing = isStakeholder && send ? { edits, queue } : undefined;
  const her = view.stakeholder?.name;
  const yours = isStakeholder ? 'Your' : her ? `${her}'s` : "The stakeholder's";
  const kept = [...view.modules, ...view.surfaces, ...view.surfaces.flatMap((s) => s.features)].filter((r) => r.hers).length;

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '4px' }}>Overseer</Text>
      <Text as="p" tone="muted" style={{ marginBottom: '24px' }}>
        {her
          ? `Where the app stands for ${isStakeholder ? 'you' : her}: what waits on ${isStakeholder ? 'you' : 'her'}, what changed, ${isStakeholder ? 'your' : 'her'} decisions, and who decides each part.`
          : 'This app has no stakeholder yet. The developer decides every part.'}
      </Text>

      {dashboard && (
        <Suspense fallback={<Text as="p" variant="small" tone="faint" style={{ marginBottom: '24px' }}>Loading what needs you…</Text>}>
          <Dashboard owner={owner} repo={repo} dashboard={dashboard} answer={answer} plain />
        </Suspense>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <Panel>
          <PanelHeader title={`${yours} decisions`} meta={view.decisions.length} />
          <PanelBody>
            {view.decisions.length === 0 ? (
              <Text tone="muted">{her ? `${isStakeholder ? 'You have' : `${her} has`} made no decisions yet.` : 'No stakeholder, so no decisions here.'}</Text>
            ) : (
              <List aria-label={`${yours} decisions`}>
                {view.decisions.map((d) => (
                  <ListItem
                    key={`${d.uid}:${d.kind}:${d.choice}`}
                    title={
                      <span>
                        <Link href={`/r/${owner}/${repo}/decisions/${d.uid}`} style={{ color: 'inherit' }}><Text variant="data" tone="muted">{d.id}</Text></Link> {d.title}: <Text style={{ fontWeight: 600 }}>{d.kind === 'refusal' ? `not ${d.choice}` : d.choice}</Text>
                      </span>
                    }
                    sub={`${d.at} · covers ${d.scopeTitle}${d.why ? ` · why: ${d.why}` : ''}`}
                    meta={
                      <span style={{ display: 'inline-flex', gap: '6px' }}>
                        {d.kind === 'refusal' && <Tag tone="crit">refused</Tag>}
                        {d.replacedBy && <Tag tone="pending">changed later by {d.replacedBy}</Tag>}
                      </span>
                    }
                  />
                ))}
              </List>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Parts and modules" meta={her ? `${kept} decided by ${isStakeholder ? 'you' : her}` : undefined} />
          <PanelBody>
            <Text as="p" variant="small" tone="muted" style={{ marginBottom: '12px' }}>
              A critical part or module is one that a person decides. Agents record each call there as a question for that person, and the change cannot merge until that person answers.
            </Text>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {view.surfaces.map((s) => (
                <section key={s.subject} aria-label={s.title}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
                    <Text variant="label" as="h3">{s.title}</Text>
                    <Controller row={s} editing={editing} />
                  </div>
                  <AreaList label={`Parts of ${s.title}`} rows={s.features} editing={editing} />
                </section>
              ))}
              <section aria-label="Modules">
                <Text variant="label" as="h3" style={{ marginBottom: '6px' }}>Modules</Text>
                <AreaList label="Modules" rows={view.modules} editing={editing} />
              </section>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Always ask" meta={view.alwaysAsk.length} />
          <PanelBody>
            <Text as="p" variant="small" tone="muted" style={{ marginBottom: '12px' }}>
              A change that does any of these cannot merge until {her ? (isStakeholder ? 'you answer' : `${her} answers`) : 'the developer answers'}. The three defaults are always on, and nobody can remove them.
            </Text>
            <List aria-label="Always ask">
              {view.alwaysAsk.map((i) => (
                <ListItem key={i.id} title={i.text} sub={i.added && `Added ${i.added}`} meta={i.isDefault ? <Tag>default · cannot be removed</Tag> : <Tag tone="accent">{isStakeholder ? 'yours' : 'added'}</Tag>} />
              ))}
              {edits.filter((e) => e.type === 'always-ask').map((e) => (
                <ListItem key={`queued:${e.text}`} title={e.text} meta={<Text variant="small" tone="accent">queued</Text>} />
              ))}
            </List>
            {editing && <AddAlwaysAsk queue={queue} />}
          </PanelBody>
        </Panel>
      </div>
      {editing && send && (
        // In view while she scrolls through the parts: the queue and the Send button.
        <div style={{ position: 'sticky', bottom: 0, paddingTop: '16px' }}>
          <YourChanges owner={owner} repo={repo} edits={edits} remove={remove} clear={clear} send={send} pending={pending} />
        </div>
      )}
    </main>
  );
}
