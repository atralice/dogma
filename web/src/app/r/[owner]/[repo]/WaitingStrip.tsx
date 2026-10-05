'use client';

import { use } from 'react';
import { Tag, Text } from '@appmap/ui';
import { age, type WaitingStripView } from '@/lib/waiting';

const strip = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 16px',
  alignItems: 'center',
  padding: '12px 16px',
  marginBottom: '24px',
  borderRadius: '8px',
  border: '1px solid color-mix(in srgb, currentColor 14%, transparent)',
} as const;

/** Waiting on you (spec 5f): live, first on the page. Nothing while it loads; null (timed out): nothing. */
export function WaitingStrip({ waiting }: { waiting: Promise<WaitingStripView | null> }) {
  const view = use(waiting);
  if (!view) return null;
  const { items, oldest, notes } = view;
  return (
    <section aria-label="Waiting on you" style={strip}>
      <Text style={{ fontWeight: 600 }}>Waiting on you · {items.length}</Text>
      {oldest ? <Text variant="small" tone="muted">oldest {age(oldest)}</Text> : <Text variant="small" tone="muted">Nothing waits for your review or decision.</Text>}
      {items.slice(0, 8).map((i) => (
        <a key={`${i.kind}:${i.ref}`} href={i.url} target="_blank" rel="noreferrer" title={i.label} style={{ color: 'inherit', textDecoration: 'none' }}>
          <Tag tone={i.kind === 'decision' ? 'accent' : 'pending'}>
            {i.kind === 'decision' ? `decide ${i.ref} ${i.label}` : `review ${i.ref}`} · {age(i.since)}
          </Tag>
        </a>
      ))}
      {items.length > 8 && <Text variant="small" tone="faint">+{items.length - 8} more</Text>}
      {view.agentsRunning !== undefined && (
        <Text variant="small" tone="muted" style={{ marginLeft: 'auto' }}>{view.agentsRunning} {view.agentsRunning === 1 ? 'agent' : 'agents'} running now</Text>
      )}
      {notes.map((n) => (
        <Text key={n} variant="small" tone="faint" style={{ flexBasis: '100%' }}>{n}</Text>
      ))}
    </section>
  );
}
