'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useInvited } from '../RepoLinks';
import { ImportedNames, type ImportAction, type ImportedNamesView } from './ImportedNames';
import { PromptActions } from '../PromptActions';
import {
  Panel,
  PanelBody,
  PanelHeader,
  Text,
  List,
  ListItem,
  CriticalMark,
  Disclosure,
  KeyValue,
  Tag,
  Button,
  InlineCode,
  TextLink,
  type KeyValueItem,
} from '@appmap/ui';
import type { ControlView as ControlViewType } from '@/lib/glance';
import { usePendingEdits } from '../usePendingEdits';
import { InlineText } from '../InlineText';
import { InviteStakeholder, type InviteAction } from './InviteStakeholder';
import { AddAlwaysAsk, AreaActions, YourChanges, type SendControl } from './ControlEdits';
import type { AreaRow } from '@/lib/control-areas';
import type { ControlEdit, ControlRequest } from '@/lib/control-requests';

interface Props {
  owner: string;
  repo: string;
  control: ControlViewType;
  /** Names from GitHub Actions. Null: no database. Left out (the local preview without --sync): no panel. */
  names?: ImportedNamesView | null;
  importNames?: ImportAction;
  /** Set for the developer: invite the stakeholder, who has no GitHub account (#93). */
  invite?: InviteAction;
  /** Set for the stakeholder: send her control changes to the developer as a GitHub issue (#95, D-95-1). */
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

/** Only a feature has a page: surfaces and modules are plain names (no code views for people, D-46). The title is the
 * link, so the buttons of the row stay outside it. */
function AreaList({ label, noun, rows, editing, basePath }: { label: string; noun: string; rows: AreaRow[]; editing?: Editing; basePath: string }) {
  const critical = rows.filter((r) => r.critical).length;
  // Folded, so the page stays short: the summary counts what is inside.
  return (
    <Disclosure summary={`${rows.length} ${noun}${rows.length === 1 ? '' : 's'}${critical ? ` · ${critical} critical` : ''}`}>
      <List aria-label={label}>
        {rows.map((r) => (
          <ListItem
            key={r.subject}
            title={r.subject.startsWith('feature:') ? <Link href={`${basePath}/f/${r.subject.slice('feature:'.length)}`} style={{ color: 'inherit' }}>{r.title}</Link> : r.title}
            sub={r.marked}
            meta={<Controller row={r} editing={editing} />}
          />
        ))}
      </List>
    </Disclosure>
  );
}

function PersonValue({ person, missing }: { person?: { name: string; role?: string }; missing: string }) {
  if (!person) return <Text tone="muted">{missing}</Text>;
  return (
    <>
      <Text>{person.name}</Text>
      {person.role && <Text tone="muted">· {person.role}</Text>}
    </>
  );
}

/** Buttons that each open a prompt in the editable box below them (spec 5k2: refine before handoff). */
function PromptChoice({ repo, choices, children }: { repo: string; choices: Array<{ label: string; aria?: string; prompt: string }>; children: ReactNode }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <div style={{ display: 'flex', gap: '16px', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {children}
        <span style={{ display: 'inline-flex', gap: '6px', flexShrink: 0 }}>
          {choices.map((c, i) => (
            <Button key={c.label} size="sm" variant={open === i ? 'primary' : 'secondary'} aria-label={c.aria} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              {c.label}
            </Button>
          ))}
        </span>
      </div>
      {open !== null && (
        <div role="region" aria-label={choices[open].aria ?? choices[open].label} style={{ marginTop: '8px' }}>
          <PromptActions repo={repo} prompt={choices[open].prompt} primary={false} />
        </div>
      )}
    </>
  );
}

export default function ControlView({ owner, repo, control, names, importNames, invite, send, pending = null }: Props) {
  // The stakeholder's changes to who decides what: take back, hand off, mark, always ask (#95). A change leaves the
  // draft when the map shows it.
  const { areas } = control;
  const rows = [...areas.modules, ...areas.surfaces, ...areas.surfaces.flatMap((s) => s.features)];
  const marks = new Map(rows.map((r) => [r.subject, r.own]));
  const asked = new Set(control.alwaysAsk.map((i) => i.text));
  const stakeholderEdits = usePendingEdits(owner, repo, (e) => (e.type === 'mark' ? marks.get(e.key) === e.decides : e.type === 'always-ask' && asked.has(e.text)), 'control-edits');
  const controlEdits = stakeholderEdits.edits as ControlEdit[];
  const invited = useInvited();
  const editing = send ? { edits: controlEdits, queue: (e: ControlEdit) => stakeholderEdits.add(e) } : undefined;
  const criticalCount = rows.filter((r) => r.critical).length;

  const people: KeyValueItem[] = [
    { term: 'Developer', value: <PersonValue person={control.developer} missing="No developer recorded" /> },
    { term: 'Stakeholder', value: <PersonValue person={control.stakeholder} missing="No stakeholder yet" /> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '16px' }}>
        Control
      </Text>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Who decides */}
        <Panel>
          <PanelHeader title="People" />
          <PanelBody>
            <KeyValue items={people} />
            {invite && control.stakeholder && <InviteStakeholder owner={owner} repo={repo} name={control.stakeholder.name} invite={invite} />}
          </PanelBody>
        </Panel>

        {/* Who decides each part and module. The stakeholder takes back, hands off and marks here. */}
        <Panel>
          <PanelHeader title="Who decides" meta={`${criticalCount} critical`} />
          <PanelBody>
            <Text as="p" variant="small" tone="muted" style={{ marginBottom: '12px' }}>
              A critical part or module is one that a person decides. Agents record each call there as a question for that person, and the change cannot merge until that person answers.
            </Text>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {areas.surfaces.map((s) => (
                <section key={s.subject} aria-label={s.title}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
                    <Text variant="label" as="h3">{s.title}</Text>
                    <Controller row={s} editing={editing} />
                  </div>
                  <AreaList label={`Parts of ${s.title}`} noun="part" rows={s.features} editing={editing} basePath={`/r/${owner}/${repo}`} />
                </section>
              ))}
              <section aria-label="Modules">
                <Text variant="label" as="h3" style={{ marginBottom: '6px' }}>Modules</Text>
                <AreaList label="Modules" noun="module" rows={areas.modules} editing={editing} basePath={`/r/${owner}/${repo}`} />
              </section>
            </div>
          </PanelBody>
        </Panel>

        {/* Always ask */}
        <Panel>
          <PanelHeader title="Always ask" meta={control.alwaysAsk.length} />
          <PanelBody>
            <Text as="p" tone="muted" variant="small" style={{ marginBottom: '12px' }}>
              A change that does any of these is a critical call. Agents record it as a proposal for the person who decides, and stop only on an important ticket.
            </Text>
            <List aria-label="Always ask">
              {control.alwaysAsk.map((item) => (
                <ListItem
                  key={item.id}
                  title={item.text}
                  sub={item.attribution && `Added ${item.attribution}`}
                  meta={item.isDefault && <Tag>default</Tag>}
                />
              ))}
              {editing?.edits.filter((e) => e.type === 'always-ask').map((e) => (
                <ListItem key={`queued:${e.text}`} title={e.text} meta={<Text variant="small" tone="accent">queued</Text>} />
              ))}
            </List>
            {editing && <AddAlwaysAsk queue={editing.queue} />}
          </PanelBody>
        </Panel>

        {/* The developer's setup: names and prompts for an agent. Not for an invited person (D-172-1). */}
        {!invited && (
          <>
            {/* Environment requirements: names only. AppMap can't see the machine, so it shows prompts, not a status. */}
            <Panel>
              <PanelHeader title="Setup" meta={control.requirements.groups.reduce((n, g) => n + g.items.length, 0)} />
              <PanelBody>
                {control.requirements.groups.length === 0 ? (
                  <Text tone="muted">No requirements recorded. Add them to .map/requirements.yaml.</Text>
                ) : (
                  <>
                    <div style={{ marginBottom: '16px' }}>
                      <PromptChoice repo={`${owner}/${repo}`} choices={[{ label: 'Check all', prompt: control.requirements.checkAll }]}>
                        <Text as="p" tone="muted" variant="small" style={{ flex: '1 1 320px' }}>
                          What a working setup needs, by name only. Open a prompt for your agent: Check reports present, missing or wrong version; Set up gets it working. AppMap can't see your machine, and never shows or asks for a value.
                        </Text>
                      </PromptChoice>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      {control.requirements.groups.map((group) => (
                        <section key={group.kind} aria-label={group.title}>
                          <Text variant="label" as="h3" style={{ marginBottom: '8px' }}>{group.title}</Text>
                          {group.items.map((r) => (
                            <div key={r.id} data-requirement={r.id} style={{ paddingBlock: '10px', borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)' }}>
                              <PromptChoice repo={`${owner}/${repo}`} choices={[{ label: 'Check', aria: `Check ${r.name}`, prompt: r.checkPrompt }, { label: 'Set up', aria: `Set up ${r.name}`, prompt: r.setupPrompt }]}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                                <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <InlineCode>{r.name}</InlineCode>
                                  <Tag tone={r.required ? 'accent' : 'neutral'}>{r.required ? 'required' : 'optional'}</Tag>
                                  {r.secret && <Tag tone="pending">secret</Tag>}
                                  {r.environments && <Text variant="small" tone="muted">{r.environments.join(', ')}</Text>}
                                  {(r.engine || r.version) && <Text variant="small" tone="muted">{r.engine ? `${r.engine} ${r.version ?? ''}`.trim() : `Version ${r.version}`}</Text>}
                                </span>
                                <Text variant="small">{r.description}</Text>
                                <Text variant="small" tone="muted">Get it: <InlineText text={r.get} /></Text>
                                {r.owner && <Text variant="small" tone="faint">Ask {r.owner}</Text>}
                              </div>
                              </PromptChoice>
                            </div>
                          ))}
                        </section>
                      ))}
                    </div>
                  </>
                )}
              </PanelBody>
            </Panel>

            {names !== undefined && <ImportedNames owner={owner} repo={repo} view={names} importNames={importNames} />}

          </>
        )}

      </div>
      {send && (
        // In view while she scrolls through the parts: the queue and the Send button.
        <div style={{ position: 'sticky', bottom: 0, paddingTop: '16px' }}>
          <YourChanges owner={owner} repo={repo} edits={controlEdits} remove={stakeholderEdits.remove} clear={stakeholderEdits.clear} send={send} pending={pending} />
        </div>
      )}
    </main>
  );
}
