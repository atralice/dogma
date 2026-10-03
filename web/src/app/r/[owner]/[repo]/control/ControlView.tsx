'use client';

import Link from 'next/link';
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
  type KeyValueItem,
} from '@appmap/ui';
import type { ControlView as ControlViewType } from '@/lib/glance';
import { buildEditPrompt, type EditActor } from '@/lib/map-edits';
import { usePendingEdits } from '../usePendingEdits';
import { PendingChanges } from '../map/MapEdits';
import { InlineText } from '../InlineText';

interface Props {
  owner: string;
  repo: string;
  control: ControlViewType;
  actor: EditActor | null;
  today: string;
}

const ROUTES: Record<string, string> = { surface: 's', feature: 'f', zone: 'z' };

function PersonValue({ person, missing }: { person?: { name: string; role?: string }; missing: string }) {
  if (!person) return <Text tone="muted">{missing}</Text>;
  return (
    <>
      <Text>{person.name}</Text>
      {person.role && <Text tone="muted">· {person.role}</Text>}
    </>
  );
}

export default function ControlView({ owner, repo, control, actor, today }: Props) {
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
      <Text as="h1" variant="title" style={{ marginBottom: '24px' }}>
        Control
      </Text>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Who decides */}
        <Panel>
          <PanelHeader title="People" />
          <PanelBody>
            <KeyValue items={people} />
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

        {/* E2E coverage: where the map points to e2e tests, and the critical gaps */}
        <Panel>
          <PanelHeader title="E2E tests" meta={`${control.e2e.covered} of ${control.e2e.features} features`} />
          <PanelBody>
            <Text as="p" tone="muted" variant="small" style={{ marginBottom: '12px' }}>
              Features list their e2e test files in <InlineCode>tests</InlineCode>. A critical part or zone with no e2e tests is a reason to keep it.
            </Text>
            {control.e2e.gaps.length === 0 ? (
              <Text tone="muted">Every critical part and zone has e2e tests.</Text>
            ) : (
              <List aria-label="Critical, with no e2e tests">
                {control.e2e.gaps.map((gap) => (
                  <ListItem
                    key={gap.subject}
                    title={gap.title}
                    sub={`${gap.subject.split(':', 1)[0]} · critical, with no e2e tests`}
                    meta={<Tag tone="crit">no e2e tests</Tag>}
                    href={hrefFor(gap.subject)}
                    linkAs={Link}
                  />
                ))}
              </List>
            )}
          </PanelBody>
        </Panel>

        {/* Always ask */}
        <Panel>
          <PanelHeader title="Always ask" meta={control.alwaysAsk.length} />
          <PanelBody>
            <Text as="p" tone="muted" variant="small" style={{ marginBottom: '12px' }}>
              Agents stop and ask the developer before a change that does any of these.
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
