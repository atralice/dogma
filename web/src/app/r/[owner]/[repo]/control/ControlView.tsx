'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ImportedNames, type ImportAction, type ImportedNamesView } from './ImportedNames';
import { ConnectPanel, type SaveChecks } from './ConnectPanel';
import { PromptActions } from '../PromptActions';
import type { LastCheck } from '@/lib/db/local-checks';
import {
  Panel,
  PanelBody,
  PanelHeader,
  Text,
  List,
  ListItem,
  CriticalMark,
  KeyValue,
  Tag,
  Button,
  InlineCode,
  TextLink,
  type KeyValueItem,
} from '@appmap/ui';
import type { ControlView as ControlViewType } from '@/lib/glance';
import { buildEditPrompt, type EditActor } from '@/lib/map-edits';
import { usePendingEdits } from '../usePendingEdits';
import { PendingChanges } from '../map/MapEdits';
import { InlineText } from '../InlineText';
import { ControlTabs } from './ControlTabs';
import { InviteStakeholder, type InviteAction } from './InviteStakeholder';
import { ROUTES } from '../E2ETabs';

interface Props {
  owner: string;
  repo: string;
  control: ControlViewType;
  actor: EditActor | null;
  today: string;
  /** Names from GitHub Actions. Null: no database. Left out (the local preview without --sync): no panel. */
  names?: ImportedNamesView | null;
  importNames?: ImportAction;
  /** The last local check of each requirement (map connect). Null: no database. */
  localChecks?: Record<string, LastCheck> | null;
  saveChecks?: SaveChecks;
  /** Set for the developer: invite the stakeholder, who has no GitHub account (#93). */
  invite?: InviteAction;
}

const CHECK_TONE = { present: 'confirmed', missing: 'crit', 'wrong-version': 'crit', unknown: 'neutral' } as const;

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

export default function ControlView({ owner, repo, control, actor, today, names, importNames, localChecks, saveChecks, invite }: Props) {
  const toolStatus = new Map(control.toolGroups.flatMap((g) => g.tools.map((t) => [t.id, t.status] as const)));
  const { edits, add, remove, clear } = usePendingEdits(owner, repo, (e) =>
    e.type === 'tool' && toolStatus.get(e.id) === (e.verdict === 'grant' ? 'granted' : 'missing')
  );
  const queuedTools = new Map(edits.flatMap((e) => (e.type === 'tool' ? [[e.id, e.verdict] as const] : [])));
  const basePath = `/r/${owner}/${repo}`;

  const hrefFor = (subject: string) => {
    const [kind, id] = subject.split(':', 2);
    return ROUTES[kind] ? `${basePath}/${ROUTES[kind]}/${id}` : undefined;
  };

  const people: KeyValueItem[] = [
    { term: 'Developer', value: <PersonValue person={control.developer} missing="No developer recorded" /> },
    { term: 'Stakeholder', value: <PersonValue person={control.stakeholder} missing="No stakeholder yet" /> },
  ];

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '16px' }}>
        Control
      </Text>
      <ControlTabs owner={owner} repo={repo} current="overview" gaps={control.e2e.gaps.length} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Who decides */}
        <Panel>
          <PanelHeader title="People" />
          <PanelBody>
            <KeyValue items={people} />
            {invite && control.stakeholder && <InviteStakeholder owner={owner} repo={repo} name={control.stakeholder.name} invite={invite} />}
          </PanelBody>
        </Panel>

        {/* Critical marks */}
        <Panel>
          <PanelHeader title="Critical" meta={control.critical.length} />
          <PanelBody>
            {control.critical.length === 0 ? (
              <Text tone="muted">Nothing marked critical yet.</Text>
            ) : (
              <List aria-label="Critical items">
                {control.critical.map((mark) => (
                  <ListItem
                    key={mark.subject}
                    title={mark.title}
                    sub={`${mark.decides} · marked ${mark.attribution}`}
                    meta={<CriticalMark hideLabel />}
                    href={hrefFor(mark.subject)}
                    linkAs={Link}
                  />
                ))}
              </List>
            )}
          </PanelBody>
        </Panel>

        {/* E2E coverage: the full view is the E2E tests tab */}
        <Panel>
          <PanelHeader title="E2E tests" meta={`${control.e2e.covered} of ${control.e2e.features} features`} />
          <PanelBody>
            <Text as="p" tone={control.e2e.gaps.length ? 'crit' : 'muted'} style={{ marginBottom: '8px' }}>
              {control.e2e.gaps.length === 0
                ? 'Every critical part and module has e2e tests.'
                : `${control.e2e.gaps.length} critical ${control.e2e.gaps.length === 1 ? 'area has' : 'areas have'} no e2e tests: ${control.e2e.gaps.map((g) => g.title).join(', ')}.`}
            </Text>
            <TextLink as={Link} href={`${basePath}/control/e2e`}>Open E2E tests →</TextLink>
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
            </List>
          </PanelBody>
        </Panel>

        {/* Tool catalog: env var names only, never values */}
        <Panel>
          <PanelHeader title="Tools" meta={control.toolGroups.reduce((n, g) => n + g.tools.length, 0)} />
          <PanelBody>
            <Text as="p" tone="muted" variant="small" style={{ marginBottom: '16px' }}>
              What agents and the developer can connect to. Agents use only granted tools marked Agents. Run <InlineCode>map doctor</InlineCode> to check which ones are ready on a machine.
            </Text>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {control.toolGroups.filter((g) => g.tools.length > 0 || g.kind === 'database').map((group) => (
                <section key={group.kind}>
                  <Text variant="label" as="h3" style={{ marginBottom: '8px' }}>{group.label}</Text>
                  {group.tools.length === 0 ? (
                    <Text variant="small" tone="faint">{group.kind === 'database' ? 'No database in the catalog.' : 'None.'}</Text>
                  ) : (
                    group.tools.map((t) => {
                      const queued = queuedTools.get(t.id);
                      return (
                        <div key={t.id} style={{ display: 'flex', gap: '16px', justifyContent: 'space-between', alignItems: 'flex-start', paddingBlock: '10px', borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                            <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                              <Text style={{ fontWeight: 600 }}>{t.name}</Text>
                              <Tag tone={t.status === 'granted' ? 'confirmed' : 'pending'}>{t.status}</Tag>
                              <Text variant="small" tone="muted">{t.who} · {t.mode}</Text>
                            </span>
                            <Text variant="small">{t.reaches}</Text>
                            <Text variant="small" tone="muted"><InlineText text={t.how} /></Text>
                            {(t.requires.length > 0 || t.env.length > 0) && (
                              <span style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', alignItems: 'baseline' }}>
                                {t.requires.length > 0 && <Text variant="small" tone="faint">Needs</Text>}
                                {t.requires.map((c) => <InlineCode key={c}>{c}</InlineCode>)}
                                {t.env.length > 0 && <Text variant="small" tone="faint">Env</Text>}
                                {t.env.map((e) => <InlineCode key={e}>{e}</InlineCode>)}
                              </span>
                            )}
                            {t.granted && <Text variant="small" tone="faint">Granted {t.granted}</Text>}
                          </div>
                          {queued ? (
                            <Text variant="small" tone="accent">{queued === 'grant' ? 'Grant' : 'Revoke'} queued</Text>
                          ) : (
                            <Button size="sm" variant={t.status === 'granted' ? 'ghost' : 'secondary'} onClick={() => add({ type: 'tool', id: t.id, name: t.name, verdict: t.status === 'granted' ? 'revoke' : 'grant' })}>
                              {t.status === 'granted' ? 'Revoke' : 'Grant'}
                            </Button>
                          )}
                        </div>
                      );
                    })
                  )}
                </section>
              ))}
            </div>
          </PanelBody>
        </Panel>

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
                              {localChecks?.[r.id] && (
                                <Tag tone={CHECK_TONE[localChecks[r.id].status]} title={`Machine ${localChecks[r.id].machine}, ${localChecks[r.id].at.slice(0, 16).replace('T', ' ')} UTC`}>
                                  {localChecks[r.id].status.replace('-', ' ')} · {localChecks[r.id].at.slice(0, 10)}
                                </Tag>
                              )}
                            </span>
                            <Text variant="small">{r.description}</Text>
                            <Text variant="small" tone="muted">Get it: <InlineText text={r.get} /></Text>
                            {(r.owner || r.tool) && (
                              <Text variant="small" tone="faint">{[r.owner && `Ask ${r.owner}`, r.tool && `Tool: ${r.tool}`].filter(Boolean).join(' · ')}</Text>
                            )}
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

        <ConnectPanel owner={owner} repo={repo} save={saveChecks} />

        {names !== undefined && <ImportedNames owner={owner} repo={repo} view={names} importNames={importNames} />}

        {/* Proof: how every change shows it works */}
        <Panel>
          <PanelHeader title="Proof" />
          <PanelBody>
            <KeyValue
              items={[
                { term: 'Tests', value: control.proof.tests ? <InlineCode>{control.proof.tests}</InlineCode> : <Text tone="muted">No test command</Text> },
                { term: 'Preview', value: control.proof.preview ?? <Text tone="muted">No preview tool</Text> },
                { term: 'Screenshots', value: control.proof.screenshots ?? <Text tone="muted">No screenshot tool</Text> },
              ]}
            />
          </PanelBody>
        </Panel>

        {edits.length > 0 && (
          <PendingChanges repo={`${owner}/${repo}`} edits={edits} prompt={buildEditPrompt(`${owner}/${repo}`, edits, actor, today)} onRemove={remove} onClear={clear} />
        )}
      </div>
    </main>
  );
}
