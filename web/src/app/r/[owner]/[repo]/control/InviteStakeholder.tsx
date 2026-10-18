'use client';

import { useState, useTransition } from 'react';
import { Button, CopyButton, Text } from '@appmap/ui';
import type { InviteResult } from '@/lib/invite-actions';

export type InviteAction = (owner: string, repo: string) => Promise<InviteResult>;

/** The developer makes a one-time sign-in link for the stakeholder, who needs no GitHub account (#93). */
export function InviteStakeholder({ owner, repo, name, invite }: { owner: string; repo: string; name: string; invite: InviteAction }) {
  const [result, setResult] = useState<InviteResult | null>(null);
  const [pending, start] = useTransition();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => setResult(await invite(owner, repo)))}>
          {pending ? 'Making a link…' : `Invite ${name} without GitHub`}
        </Button>
        <Text variant="small" tone="muted">{name} signs in with a one-time link and sees the Map, Decisions and Control.</Text>
      </div>
      {result?.ok === false && <Text tone="crit" variant="small">{result.error}</Text>}
      {result?.ok && (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <CopyButton text={result.url} label="Copy the invitation link" size="sm" />
          <Text variant="small" tone="muted">Send it to {result.name}. It works once, for {result.days} days. Anyone with the link can use it.</Text>
        </div>
      )}
    </div>
  );
}
