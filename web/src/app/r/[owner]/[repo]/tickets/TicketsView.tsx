'use client';

import { useEffect, useState } from 'react';
import { Button, Callout, Checkbox, CopyButton, LinkButton, Panel, PanelBody, PanelHeader, Tag, Text } from '@appmap/ui';
import { buildTicketPrompt, type PickedTicket, type Ticket, type TicketContext } from '@/lib/ticket-prompt';
import { claudeCliLink, claudeDesktopLink, CLI_PROMPT_LIMIT, DESKTOP_PROMPT_LIMIT } from '@/lib/map-edits';

interface Props {
  owner: string;
  repo: string;
  /** `null`: the token cannot read issues. `failed`: GitHub did not answer. */
  tickets: Ticket[] | null | 'failed';
  contexts: Record<number, TicketContext>;
}

// The pick is a draft for a prompt in this browser only. The `important` mark stays in AppMap: it is not a label.
const storageKey = (owner: string, repo: string) => `appmap:tickets:v1:${owner}/${repo}`;
type Pick = { order: number[]; important: number[] };

function usePick(owner: string, repo: string, open: ReadonlySet<number>) {
  const [pick, setPick] = useState<Pick>({ order: [], important: [] });
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey(owner, repo)) ?? 'null');
      // A ticket that was closed leaves the pick.
      if (saved && Array.isArray(saved.order)) {
        setPick({
          order: saved.order.filter((n: unknown) => open.has(n as number)),
          important: (saved.important ?? []).filter((n: unknown) => open.has(n as number)),
        });
      }
    } catch {}
    // `open` comes from the page's data, which only changes on navigation.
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

export default function TicketsView({ owner, repo, tickets, contexts }: Props) {
  const byNumber = new Map((Array.isArray(tickets) ? tickets : []).map((t) => [t.number, t]));
  const { pick, update } = usePick(owner, repo, new Set(byNumber.keys()));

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

  return (
    <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 24px' }}>
      <Text as="h1" variant="title" style={{ marginBottom: '8px' }}>Tickets</Text>
      <Text tone="muted" as="p" style={{ marginBottom: '24px' }}>
        Pick the tickets for your agent, put them in merge order, and copy one prompt. The prompt adds what the map says about the parts each ticket names. Mark a ticket important to plan it with the agent and answer its critical calls yourself.
      </Text>

      {tickets === 'failed' ? (
        <Callout tone="pending" title="GitHub did not return the issues">
          This is often a rate limit or a short outage. Reload the page in a few minutes.
        </Callout>
      ) : tickets === null ? (
        <Callout tone="pending" title="AppMap cannot read the issues of this repository">
          Give the AppMap GitHub App the Issues (read) permission, then accept the new permission on the installation.
        </Callout>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 560px', minWidth: 0 }}>
            <Panel>
              <PanelHeader title="Open issues" meta={tickets.length} />
              <PanelBody>
                {tickets.length === 0 && <Text tone="muted">No open issues.</Text>}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {tickets.map((t, i) => {
                    const parts = contexts[t.number]?.parts ?? [];
                    return (
                      <div key={t.number} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '10px 0', borderTop: i ? divider : undefined }}>
                        <Checkbox checked={pick.order.includes(t.number)} onChange={() => toggle(t.number)} aria-label={`Pick #${t.number}`} />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                          <Text>
                            <a href={t.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>#{t.number}</a> {t.title}
                          </Text>
                          {(t.labels.length > 0 || parts.length > 0) && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                              {parts.map((p) => (
                                <Tag key={p.subject} tone={p.critical ? 'crit' : 'accent'} title={p.control}>{p.title}</Tag>
                              ))}
                              {t.labels.map((l) => <Tag key={l}>{l}</Tag>)}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </PanelBody>
            </Panel>
          </div>

          <div style={{ flex: '1 1 380px', minWidth: 0, position: 'sticky', top: '16px' }}>
            <Panel>
              <PanelHeader
                title="Work prompt"
                meta={picked.length}
                actions={picked.length > 0 && <Button size="sm" variant="ghost" onClick={() => update({ order: [], important: [] })}>Clear</Button>}
              />
              <PanelBody>
                {picked.length === 0 ? (
                  <Text variant="small" tone="muted">Pick one or more tickets.</Text>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <Text variant="small" tone="muted">
                      {picked.length === 1
                        ? 'One ticket: one branch and one pull request.'
                        : 'Merge order: one branch and one pull request for each ticket, stacked in this order, and a draft pull request that merges all of them for tests.'}
                    </Text>
                    <ol style={{ margin: 0, paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {picked.map(({ ticket, important }, i) => (
                        <li key={ticket.number}>
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Text variant="small" style={{ minWidth: 0 }}>#{ticket.number} {ticket.title}</Text>
                            <div style={{ display: 'flex', gap: '2px', flexShrink: 0 }}>
                              {picked.length > 1 && (
                                <>
                                  <Button size="sm" variant="ghost" aria-label="Merge earlier" disabled={i === 0} onClick={() => move(i, -1)}>↑</Button>
                                  <Button size="sm" variant="ghost" aria-label="Merge later" disabled={i === picked.length - 1} onClick={() => move(i, 1)}>↓</Button>
                                </>
                              )}
                              <Button size="sm" variant="ghost" aria-label="Remove this ticket" onClick={() => toggle(ticket.number)}>✕</Button>
                            </div>
                          </div>
                          <Checkbox label="Important: plan first, ask before critical calls" checked={important} onChange={(e) => markImportant(ticket.number, e.target.checked)} />
                        </li>
                      ))}
                    </ol>
                    <Text variant="small" tone="muted">
                      AppMap does not run the agent. Your agent builds, records the calls a person owns as proposed decisions, and opens pull requests. You answer each decision on the Decisions page and merge.
                    </Text>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {prompt.length <= CLI_PROMPT_LIMIT && (
                        <LinkButton href={claudeCliLink(`${owner}/${repo}`, prompt)} size="sm" variant="primary">Open in Claude Code</LinkButton>
                      )}
                      {prompt.length <= DESKTOP_PROMPT_LIMIT && <LinkButton href={claudeDesktopLink(prompt)} size="sm">Open in Claude desktop</LinkButton>}
                      <CopyButton text={prompt} label="Copy prompt" size="sm" />
                    </div>
                    <details>
                      <summary style={{ cursor: 'pointer' }}><Text variant="small" tone="muted">Show the prompt ({prompt.length.toLocaleString('en')} characters)</Text></summary>
                      <pre style={{ whiteSpace: 'pre-wrap', fontSize: '12px', margin: '8px 0 0' }}>{prompt}</pre>
                    </details>
                  </div>
                )}
              </PanelBody>
            </Panel>
          </div>
        </div>
      )}
    </main>
  );
}
