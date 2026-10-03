'use client';

import Link from 'next/link';
import {
  Panel,
  PanelBody,
  PanelHeader,
  Text,
  List,
  ListItem,
  Criticality,
  KeyValue,
  DataTable,
  Tag,
  type Column,
  type KeyValueItem,
} from '@appmap/ui';
import type { ControlView as ControlViewType } from '@/lib/glance';

interface Props {
  owner: string;
  repo: string;
  control: ControlViewType;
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

export default function ControlView({ owner, repo, control }: Props) {
  const basePath = `/r/${owner}/${repo}`;

  const hrefFor = (subject: string) => {
    const [kind, id] = subject.split(':', 2);
    return ROUTES[kind] ? `${basePath}/${ROUTES[kind]}/${id}` : undefined;
  };

  const people: KeyValueItem[] = [
    { term: 'Developer', value: <PersonValue person={control.developer} missing="No developer recorded" /> },
    { term: 'Stakeholder', value: <PersonValue person={control.stakeholder} missing="No stakeholder yet" /> },
  ];

  type ToolRow = ControlViewType['tools'][number];
  const toolColumns: Column<ToolRow>[] = [
    { key: 'name', header: 'Tool', render: (t: ToolRow) => <Text style={{ fontWeight: 600 }}>{t.name}</Text> },
    { key: 'kind', header: 'Kind', render: (t: ToolRow) => <Tag>{t.kind}</Tag> },
    { key: 'mode', header: 'Mode', render: (t: ToolRow) => <Text tone="muted">{t.mode}</Text> },
    { key: 'who', header: 'Who', render: (t: ToolRow) => <Text tone="muted">{t.who}</Text> },
    {
      key: 'status',
      header: 'Status',
      render: (t: ToolRow) => <Tag tone={t.status === 'granted' ? 'confirmed' : 'pending'}>{t.status}</Tag>,
    },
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
                    meta={<Criticality level="critical" hideLabel />}
                    href={hrefFor(mark.subject)}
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

        {/* Tool catalog: names only, never values */}
        <Panel>
          <PanelHeader title="Tools" meta={control.tools.length} />
          {control.tools.length === 0 ? (
            <PanelBody>
              <Text tone="muted">No tools in the catalog yet.</Text>
            </PanelBody>
          ) : (
            <DataTable caption="Tool catalog" columns={toolColumns} rows={control.tools} getRowKey={(t) => t.id} />
          )}
        </Panel>
      </div>
    </main>
  );
}
