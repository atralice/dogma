'use client';

import Link from 'next/link';
import { use } from 'react';
import { Panel, PanelBody, PanelHeader, Tag, Text } from '@appmap/ui';
import type { DashboardView } from '@/lib/dashboard-service';
import type { ChangeItem } from '@/lib/dashboard';
import { age } from '@/lib/waiting';
import { DecisionItem } from './DecisionItem';
import { BranchAnswerForm, SendToAgent, type AnswerAction } from './BranchAnswer';

const link = { color: 'inherit' } as const;
const rule = { borderTop: '1px solid color-mix(in srgb, currentColor 12%, transparent)', paddingTop: '12px' } as const;

/**
 * Needs you (spec 5h): the one list of what waits on this person (D-185-1), with a count. Each item shows how long it
 * waits. Each decision is a decision card.
 * `plain` (the stakeholder's view): no links to GitHub and no branch names, so nothing asks her to read code.
 */
function NeedsYou({ owner, repo, view, answer, plain }: { owner: string; repo: string; view: DashboardView['needsYou']; answer?: AnswerAction; plain?: boolean }) {
  return (
    <Panel style={{ marginBottom: '24px' }}>
      <PanelHeader title="Needs you" meta={view.count} />
      <PanelBody>
        {view.count === 0 && <Text tone="muted">Nothing waits for your decision or review.</Text>}
        {view.notes.map((n) => <Text key={n} as="p" variant="small" tone="faint">{n}</Text>)}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {view.reviews.length > 0 && (
            <section aria-label="Pull requests to review">
              <Text variant="label" as="p" style={{ marginBottom: '6px' }}>Approve · {view.reviews.length}</Text>
              {view.reviews.map((r) => (
                <div key={r.ref} style={{ display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap', paddingBlock: '2px' }}>
                  <a href={r.url} target="_blank" rel="noreferrer" style={link}><Text variant="data">{r.ref}</Text></a>
                  <Text>{r.label}</Text>
                  <Text variant="small" tone="faint">waiting {age(r.since)}</Text>
                </div>
              ))}
            </section>
          )}
          {view.handoffs.map((h) => (
            <section key={`handoff-${h.pr}`} aria-label={`Answers on #${h.pr}`}>
              <Text variant="label" as="p" style={{ marginBottom: '6px' }}>
                Send to your agent · <a href={h.url} target="_blank" rel="noreferrer" style={link}>#{h.pr}</a> · {h.branch}
              </Text>
              {h.lines.map((l) => <Text key={l} as="p">{l}, send to your agent.</Text>)}
              {h.since && <Text variant="small" tone="faint" as="p">waiting {age(h.since)}</Text>}
              <div style={{ marginTop: '6px' }}><SendToAgent repo={`${owner}/${repo}`} prompt={h.prompt} /></div>
            </section>
          ))}
          {view.controlRequests.map((c) => (
            <section key={`control-${c.issue}`} aria-label={`Control changes in #${c.issue}`}>
              <Text variant="label" as="p" style={{ marginBottom: '6px' }}>
                Send to your agent · <a href={c.url} target="_blank" rel="noreferrer" style={link}>#{c.issue}</a> · control changes
              </Text>
              <Text as="p">{c.title}</Text>
              <Text variant="small" tone="faint" as="p">Sent in AppMap, waiting {age(c.at)}. Agents follow it when its pull request merges.</Text>
              <div style={{ marginTop: '6px' }}><SendToAgent repo={`${owner}/${repo}`} prompt={c.prompt} /></div>
            </section>
          ))}
          {view.branches.map((g) => (
            <section key={g.pr} aria-label={`Decisions on #${g.pr}`}>
              {plain ? (
                <Text variant="label" as="p" style={{ marginBottom: '6px' }}>Decide on a change in progress{g.title ? ` · ${g.title}` : ''}</Text>
              ) : (
                <Text variant="label" as="p" style={{ marginBottom: '6px' }}>
                  Decide on <a href={g.url} target="_blank" rel="noreferrer" style={link}>#{g.pr}</a>{g.title ? ` · ${g.title}` : ''} · {g.branch}
                </Text>
              )}
              {g.decisions.map((d) => (
                <div key={d.uid}>
                  <DecisionItem d={d} mine defaultOpen branch={g.branch} waiting={age(d.since)} />
                  {answer && <div style={{ paddingLeft: '52px' }}><BranchAnswerForm owner={owner} repo={repo} pr={g.pr} d={d} answer={answer} /></div>}
                </div>
              ))}
            </section>
          ))}
          {view.main.length > 0 && (
            <section aria-label="Open decisions">
              <Text variant="label" as="p" style={{ marginBottom: '6px' }}>
                Decide · <Link href={`/r/${owner}/${repo}/decisions`} style={link}>Decisions page</Link>
              </Text>
              {/* A question with no proposal has no day: it shows no age. */}
              {view.main.map((d) => <DecisionItem key={d.uid} d={d} mine defaultOpen waiting={d.proposed?.at && age(d.proposed.at)} />)}
            </section>
          )}
        </div>
      </PanelBody>
    </Panel>
  );
}

function Change({ c, plain }: { c: ChangeItem; plain?: boolean }) {
  // The stakeholder approves by answering her decisions (D-96-2); otherwise the developer who reviewed, or merged (#134).
  const approved = c.stakeholder
    ? `approved by ${c.stakeholder.name} on ${c.stakeholder.at}${c.approvedBy.length ? `, reviewed by ${c.approvedBy.join(', ')}` : ''}`
    : c.approvedBy.length
      ? `approved by ${c.approvedBy.join(', ')}`
      : c.mergedBy
        ? `merged by ${c.mergedBy}`
        : c.kind === 'pr'
          ? 'no approval recorded'
          : null;
  return (
    <div style={{ ...rule, display: 'flex', flexDirection: 'column', gap: '4px', paddingBottom: '12px' }}>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' }}>
        {!plain && <a href={c.url} target="_blank" rel="noreferrer" style={link}><Text variant="data">{c.kind === 'pr' ? `#${c.ref}` : c.ref.slice(0, 7)}</Text></a>}
        <Text style={{ fontWeight: 600 }}>{c.title}</Text>
        <Text variant="small" tone="faint">{c.at.slice(0, 10)}{!plain && c.author ? ` · ${c.author}` : ''}{approved ? ` · ${approved}` : ''}</Text>
        {c.kind === 'commit' ? <Tag tone="crit">no proof attached, no summary</Tag> : !c.proof && <Tag tone="crit">no proof attached</Tag>}
      </div>
      {c.summary ? (
        <Text as="p" style={{ whiteSpace: 'pre-wrap' }}>{c.summary}</Text>
      ) : c.message && !plain ? (
        <Text as="p" variant="small" tone="muted" style={{ whiteSpace: 'pre-wrap' }}>{c.message}</Text>
      ) : (
        c.kind === 'pr' && <Text variant="small" tone="faint">The pull request has no plain summary.</Text>
      )}
    </div>
  );
}

/** What changed (spec 5h): the plain summaries of what merged since the last visit, grouped by feature. */
function WhatChanged({ view, plain }: { view: DashboardView['whatChanged']; plain?: boolean }) {
  return (
    <Panel style={{ marginBottom: '32px' }}>
      <PanelHeader title="What changed" meta={view?.count} />
      <PanelBody>
        {view === null ? (
          <Text tone="muted">What changed needs the AppMap database and the GitHub sync.</Text>
        ) : (
          <>
            <Text variant="small" tone="muted" as="p" style={{ marginBottom: '12px' }}>
              {view.lastVisit ? `Since your last visit, ${view.since.slice(0, 16).replace('T', ' ')} UTC.` : `In the last days, since ${view.since.slice(0, 10)}. Next time, since this visit.`}
            </Text>
            {view.count === 0 && <Text tone="muted">Nothing merged since then.</Text>}
            {view.groups.map((g) => (
              <section key={g.key} aria-label={g.title} style={{ marginBottom: '12px' }}>
                <Text variant="label" as="p" style={{ marginBottom: '6px' }}>{g.title} · {g.items.length}</Text>
                {g.items.map((c) => <Change key={`${c.kind}:${c.ref}`} c={c} plain={plain} />)}
              </section>
            ))}
          </>
        )}
      </PanelBody>
    </Panel>
  );
}

/**
 * The developer dashboard: Needs you, then What changed. Nothing while it loads; null (timed out): nothing.
 * `plain`: the stakeholder's home, with no GitHub links, branch names or commit messages.
 */
export function Dashboard({ owner, repo, dashboard, answer, plain }: { owner: string; repo: string; dashboard: Promise<DashboardView | null>; answer?: AnswerAction; plain?: boolean }) {
  const view = use(dashboard);
  if (!view) return null;
  return (
    <>
      <NeedsYou owner={owner} repo={repo} view={view.needsYou} answer={answer} plain={plain} />
      <WhatChanged view={view.whatChanged} plain={plain} />
    </>
  );
}
