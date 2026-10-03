'use client';

import { useEffect, useState } from 'react';
import { Button, Callout, Checkbox, CopyButton, CriticalMark, LinkButton, ModeSwitch, Panel, PanelHeader, Select, Tag, Text, TextInput } from '@appmap/ui';
import { buildTicketPrompt, filterTickets, type PickedTicket, type Ticket, type TicketContext, type TicketFilter, type TicketPull } from '@/lib/ticket-prompt';
import { claudeCliLink, claudeDesktopLink, CLI_PROMPT_LIMIT, DESKTOP_PROMPT_LIMIT } from '@/lib/map-edits';

interface Props {
  owner: string;
  repo: string;
  /** `null`: the token cannot read issues. `failed`: GitHub did not answer. */
  tickets: Ticket[] | null | 'failed';
  contexts: Record<number, TicketContext>;
  /** The open pull request of each ticket in progress. `null`: the token cannot read pull requests. */
  pulls: Record<number, TicketPull> | null;
}

// The pick is a draft for a prompt in this browser only. The `important` mark stays in AppMap: it is not a label.
const storageKey = (owner: string, repo: string) => `appmap:tickets:v1:${owner}/${repo}`;
type Pick = { order: number[]; important: number[] };

function usePick(owner: string, repo: string, pickable: ReadonlySet<number>) {
  const [pick, setPick] = useState<Pick>({ order: [], important: [] });
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(owner, repo)) ?? 'null');
      // A ticket that was closed, or that is now in progress, leaves the pick.
      if (saved && Array.isArray(saved.order)) {
        setPick({
          order: saved.order.filter((n: unknown) => pickable.has(n as number)),
          important: (saved.important ?? []).filter((n: unknown) => pickable.has(n as number)),
        });
      }
    } catch {}
    // `pickable` comes from the page's data, which only changes on navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, repo]);
  const update = (next: Pick) => {
    setPick(next);
    try {
      if (next.order.length) localStorage.setItem(storageKey(owner, repo), JSON.stringify(next));
      else localStorage.removeItem(storageKey(owner, repo));
    } catch {}
  };
  return { pick, update };
}

const divider = '1px solid color-mix(in srgb, currentColor 12%, transparent)';
const pickedRow = 'color-mix(in srgb, currentColor 6%, transparent)';
// Each label gets a hue from a hash of its text, so the same label always has the same colour. Mixed with the
// text colour, it stays readable on dark and light grounds.
const labelStyle = (label: string) => {
  let hash = 0;
  for (const c of label) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  const hue = Math.abs(hash) % 360;
  return {
    color: `color-mix(in oklch, oklch(0.72 0.14 ${hue}) 65%, currentColor)`,
    borderColor: `oklch(0.72 0.14 ${hue} / 0.5)`,
    backgroundColor: `oklch(0.72 0.14 ${hue} / 0.14)`,
  };
};
const STATUSES = ['all', 'to do', 'in progress'] as const;
const NO_FILTER: TicketFilter = { text: '', author: '', label: '', assignee: '', milestone: '', part: '', status: 'all' };

const options = (any: string, values: Iterable<string>) => [{ value: '', label: any }, ...[...new Set(values)].sort().map((v) => ({ value: v, label: v }))];

export default function TicketsView({ owner, repo, tickets, contexts, pulls }: Props) {
  const all = Array.isArray(tickets) ? tickets : [];
  const pullOf = pulls ?? {};
  const byNumber = new Map(all.map((t) => [t.number, t]));
  // D-22: a ticket in progress cannot be picked again.
  const { pick, update } = usePick(owner, repo, new Set(all.filter((t) => !pullOf[t.number]).map((t) => t.number)));
  const [filter, setFilter] = useState<TicketFilter>(NO_FILTER);
  const [more, setMore] = useState(false);
  const set = (key: keyof TicketFilter) => (e: { target: { value: string } }) => setFilter({ ...filter, [key]: e.target.value });

  const toggle = (n: number) =>
    update(
      pick.order.includes(n)
        ? { order: pick.order.filter((x) => x !== n), important: pick.important.filter((x) => x !== n) }
        : { ...pick, order: [...pick.order, n] }
    );
  const move = (i: number, by: -1 | 1) => {
    const order = [...pick.order];
    [order[i], order[i + by]] = [order[i + by], order[i]];
    update({ ...pick, order });
  };
  const markImportant = (n: number, on: boolean) =>
    update({ ...pick, important: on ? [...pick.important, n] : pick.important.filter((x) => x !== n) });

  const picked: PickedTicket[] = pick.order.flatMap((n) => {
    const ticket = byNumber.get(n);
    return ticket ? [{ ticket, context: contexts[n] ?? { parts: [], decisions: {} }, important: pick.important.includes(n) }] : [];
  });
  const prompt = buildTicketPrompt(`${owner}/${repo}`, picked);
  const shown = filterTickets(all, filter, pullOf, contexts);
  const select = { style: { width: 'auto' } };

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <Text as="h1" variant="title">Tickets</Text>

      {tickets === 'failed' ? (
        <Callout tone="pending" title="GitHub did not return the issues">
          This is often a rate limit or a short outage. Reload the page in a few minutes.
        </Callout>
      ) : tickets === null ? (
        <Callout tone="pending" title="AppMap cannot read the issues of this repository">
          Give the AppMap GitHub App the Issues (read) permission, then accept the new permission on the installation.
        </Callout>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <TextInput type="search" placeholder="Filter" aria-label="Filter tickets by title or number" value={filter.text} onChange={set('text')} style={{ width: '220px' }} />
              <Select aria-label="Author" value={filter.author} onChange={set('author')} options={options('Any author', all.map((t) => t.author).filter(Boolean))} {...select} />
              <Select aria-label="Label" value={filter.label} onChange={set('label')} options={options('Any label', all.flatMap((t) => t.labels))} {...select} />
              <Button variant="ghost" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer filters' : 'More filters'}</Button>
              <span style={{ flex: '1 1 0' }} />
              <ModeSwitch aria-label="Status" modes={STATUSES} tones={{ 'in progress': 'pending' }} value={filter.status} onChange={(status) => setFilter({ ...filter, status })} />
            </div>
            {more && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <Select aria-label="Assignee" value={filter.assignee} onChange={set('assignee')} options={options('Any assignee', all.flatMap((t) => t.assignees))} {...select} />
                <Select aria-label="Milestone" value={filter.milestone} onChange={set('milestone')} options={options('Any milestone', all.flatMap((t) => (t.milestone ? [t.milestone] : [])))} {...select} />
                <Select aria-label="Map part" value={filter.part} onChange={set('part')} options={options('Any map part', Object.values(contexts).flatMap((c) => c.parts.map((p) => p.subject)))} {...select} />
              </div>
            )}
            {pulls === null && (
              <Text variant="small" tone="muted">
                AppMap cannot read the pull requests, so it cannot show which tickets are in progress. Give the AppMap GitHub App the Pull requests (read) permission.
              </Text>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', alignItems: 'flex-start' }}>
            <div style={{ flex: '999 1 560px', minWidth: 0 }}>
              <Panel>
                {shown.length === 0 && (
                  <Text as="p" variant="small" tone="muted" style={{ padding: '16px' }}>
                    {all.length === 0 ? 'No open issues.' : 'No ticket matches the filters.'}
                  </Text>
                )}
                {shown.map((t, i) => {
                  const pull = pullOf[t.number];
                  const pos = pick.order.indexOf(t.number);
                  const critical = (contexts[t.number]?.parts ?? []).some((p) => p.critical);
                  return (
                    <div
                      key={t.number}
                      style={{ display: 'flex', gap: '12px', alignItems: 'center', padding: '12px 16px', borderTop: i ? divider : undefined, background: pos >= 0 ? pickedRow : undefined }}
                    >
                      <Checkbox
                        checked={pos >= 0}
                        disabled={Boolean(pull)}
                        onChange={() => toggle(t.number)}
                        aria-label={pull ? `#${t.number} is in progress` : `Pick #${t.number}`}
                        title={pull ? 'In progress: it has an open pull request' : undefined}
                      />
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <Text>
                          <a href={t.url} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>
                            <Text variant="data" tone="faint">#{t.number}</Text>
                          </a>{' '}
                          {t.title}
                          {critical && <> <CriticalMark hideLabel /></>}
                        </Text>
                        {t.labels.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {t.labels.map((l) => <Tag key={l} style={labelStyle(l)}>{l}</Tag>)}
                          </div>
                        )}
                      </div>
                      {pos >= 0 && <Text variant="data" tone="accent" aria-label={`Merge order ${pos + 1}`}>{pos + 1}</Text>}
                      {pull && (
                        <a href={pull.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', flexShrink: 0 }}>
                          <Tag tone={pull.draft ? 'neutral' : 'pending'}>#{pull.number} {pull.draft ? 'draft' : 'open'}</Tag>
                        </a>
                      )}
                    </div>
                  );
                })}
              </Panel>
            </div>

            <div style={{ flex: '1 1 360px', maxWidth: '420px', minWidth: 0, position: 'sticky', top: '16px' }}>
              <Panel>
                <PanelHeader
                  title="Work prompt"
                  meta={picked.length}
                  actions={picked.length > 0 && <Button size="sm" variant="ghost" onClick={() => update({ order: [], important: [] })}>Clear</Button>}
                />
                {picked.length === 0 ? (
                  <Text as="p" variant="small" tone="muted" style={{ padding: '16px' }}>Pick tickets. The order you pick is the merge order.</Text>
                ) : (
                  <>
                    <ol style={{ listStyle: 'none', margin: 0, padding: '0 16px' }}>
                      {picked.map(({ ticket, important }, i) => (
                        <li key={ticket.number} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '12px 0', borderTop: i ? divider : undefined }}>
                          <Text variant="data" tone="faint" style={{ width: '16px', paddingTop: '1px' }}>{i + 1}</Text>
                          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <Text variant="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={ticket.title}>
                              #{ticket.number} {ticket.title}
                            </Text>
                            <Checkbox label="Important" title="Plan it with the agent first, and answer its critical calls yourself" checked={important} onChange={(e) => markImportant(ticket.number, e.target.checked)} />
                          </div>
                          <div style={{ display: 'flex', gap: '2px', flexShrink: 0 }}>
                            {picked.length > 1 && (
                              <>
                                <Button size="sm" variant="ghost" aria-label="Merge earlier" disabled={i === 0} onClick={() => move(i, -1)}>↑</Button>
                                <Button size="sm" variant="ghost" aria-label="Merge later" disabled={i === picked.length - 1} onClick={() => move(i, 1)}>↓</Button>
                              </>
                            )}
                            <Button size="sm" variant="ghost" aria-label="Remove this ticket" onClick={() => toggle(ticket.number)}>✕</Button>
                          </div>
                        </li>
                      ))}
                    </ol>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', padding: '16px', borderTop: divider }}>
                      {prompt.length <= CLI_PROMPT_LIMIT ? (
                        <LinkButton href={claudeCliLink(`${owner}/${repo}`, prompt)} size="sm" variant="primary">Open in Claude Code</LinkButton>
                      ) : (
                        prompt.length <= DESKTOP_PROMPT_LIMIT && <LinkButton href={claudeDesktopLink(prompt)} size="sm" variant="primary">Open in Claude desktop</LinkButton>
                      )}
                      <CopyButton text={prompt} label="Copy prompt" size="sm" />
                    </div>
                  </>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
