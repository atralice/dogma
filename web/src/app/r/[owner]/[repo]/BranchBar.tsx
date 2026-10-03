'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Select, Tag, Text, type TagTone } from '@appmap/ui';
import type { BranchView } from '@/lib/branch-view';
import type { DiffItem } from '@/lib/map-diff';

/**
 * Picks the branch whose map every page shows. `?branch=` sets it for this repo (proxy.ts); a full load, not a Link,
 * so nothing prefetches a branch change.
 */
export function BranchPicker({ branch }: { branch: BranchView }) {
  const options = branch.branches.map(b => ({
    value: b.name,
    label: b.name === branch.defaultBranch ? `${b.name} (production)` : b.pr ? `${b.name} · #${b.pr.number}` : b.name,
  }));
  return (
    <Select
      aria-label="Branch"
      options={options}
      value={branch.current}
      onChange={e => {
        const url = new URL(window.location.href);
        url.searchParams.set('branch', e.target.value);
        window.location.assign(url);
      }}
      style={{ width: 'auto', maxWidth: '280px' }}
    />
  );
}

const Items = ({ label, items, tone, href }: { label: string; items: DiffItem[]; tone: TagTone; href?: (id: string) => string }) =>
  items.length === 0 ? null : (
    <Row label={label}>
      {items.map(i => (
        <Tag key={i.id} tone={tone}>
          {href ? <Link href={href(i.id)} style={{ color: 'inherit' }}>{i.title}</Link> : i.title}
        </Tag>
      ))}
    </Row>
  );

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
    <Text variant="small" tone="muted" style={{ minWidth: '150px' }}>{label}</Text>
    {children}
  </div>
);

/** On a branch other than the default branch: what its map changes, and the status of its open pull request. */
export function BranchBar({ owner, repo, branch }: { owner: string; repo: string; branch: BranchView }) {
  const { diff, pull, pullUnavailable } = branch;
  if (!diff) return null;
  const base = `/r/${owner}/${repo}`;
  const feature = (id: string) => `${base}/f/${id}`;
  const empty = !Object.values(diff.features).some(l => l.length) && !diff.zonesTouched.length && !diff.pendingDecisions.length;
  return (
    <section aria-label="Branch changes" style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px 24px', borderBottom: '1px solid color-mix(in srgb, currentColor 12%, transparent)' }}>
      <Text variant="small">
        Map from branch <Text variant="data">{branch.current}</Text>, compared with <Text variant="data">{branch.defaultBranch}</Text>.
      </Text>
      {empty && <Text variant="small" tone="muted">The map on this branch is the same as on {branch.defaultBranch}.</Text>}
      <Items label="Features added" items={diff.features.added} tone="confirmed" href={feature} />
      <Items label="Features changed" items={diff.features.changed} tone="accent" href={feature} />
      <Items label="Features deprecated" items={diff.features.deprecated} tone="pending" href={feature} />
      <Items label="Features removed" items={diff.features.removed} tone="crit" />
      <Items label="Zones touched" items={diff.zonesTouched} tone="neutral" href={id => `${base}/z/${id}`} />
      {pull && (
        <Row label="Pull request">
          <a href={pull.url} target="_blank" rel="noreferrer"><Text variant="small">#{pull.number} {pull.title}</Text></a>
          {pull.draft && <Tag tone="neutral">Draft</Tag>}
          {pull.checks === null ? <Tag tone="neutral">Checks unknown</Tag>
            : pull.checks.failed ? <Tag tone="crit">{pull.checks.failed} checks failed</Tag>
            : pull.checks.pending ? <Tag tone="pending">{pull.checks.pending} checks running</Tag>
            : pull.checks.passed ? <Tag tone="confirmed">{pull.checks.passed} checks passed</Tag>
            : <Tag tone="neutral">No checks</Tag>}
          {pull.reviews === null ? <Tag tone="neutral">Reviews unknown</Tag> : (
            <>
              {pull.reviews.approved.length > 0 && <Tag tone="confirmed">Approved by {pull.reviews.approved.join(', ')}</Tag>}
              {pull.reviews.changesRequested.length > 0 && <Tag tone="crit">Changes requested by {pull.reviews.changesRequested.join(', ')}</Tag>}
              {pull.reviews.approved.length + pull.reviews.changesRequested.length === 0 && <Tag tone="pending">No approvals</Tag>}
            </>
          )}
        </Row>
      )}
      {!pull && !pullUnavailable && <Row label="Pull request"><Text variant="small" tone="muted">No open pull request from this branch.</Text></Row>}
      {pullUnavailable && <Row label="Pull request"><Text variant="small" tone="muted">{pullUnavailable}</Text></Row>}
      {diff.pendingDecisions.length > 0 && (
        <Row label="Decisions pending">
          {diff.pendingDecisions.map(d => (
            <Tag key={d.uid} tone="pending">
              <Link href={`${base}/decisions`} style={{ color: 'inherit' }}>{d.id} {d.title}</Link>
              {d.assignee && <> · {d.assignee}</>}
            </Tag>
          ))}
        </Row>
      )}
    </section>
  );
}
