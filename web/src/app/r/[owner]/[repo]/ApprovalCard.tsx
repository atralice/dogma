'use client';

import { useState } from 'react';
import { Button, Text, TextArea } from '@appmap/ui';
import type { PullApproval } from '@/lib/pull-approvals';

export type ApprovalResult = { ok: true; url: string } | { ok: false; error: string };
/** The server action that posts her approval (`approveOnBranch`). The page passes it, so this file imports no server code. */
export type ApproveAction = (owner: string, repo: string, pr: number, headSha: string, verdict: 'approved' | 'rejected', reason?: string) => Promise<ApprovalResult>;

/**
 * The decision part of one pull request, for the stakeholder (spec 7, job 6): the plain summary, her parts by name, her
 * decisions and the preview. Approve, or reject with a reason in her words. No code, no diffs, no file paths.
 */
export function ApprovalCard({ owner, repo, a, approve }: { owner: string; repo: string; a: PullApproval; approve?: ApproveAction }) {
  const [rejecting, setRejecting] = useState(false);
  const [why, setWhy] = useState('');
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: 'approved' | 'rejected' }>({});

  const send = async (verdict: 'approved' | 'rejected') => {
    if (!approve) return;
    setState({ busy: true });
    const res = await approve(owner, repo, a.pr, a.headSha, verdict, verdict === 'rejected' ? why : undefined);
    setState(res.ok ? { done: verdict } : { error: res.error });
  };

  return (
    <section aria-label={`Approve #${a.pr}`} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <Text variant="label" as="p">
        Approve · {a.title ?? `Change #${a.pr}`}
      </Text>
      {a.parts.length > 0 && <Text as="p">It changes your parts: {a.parts.join(', ')}.</Text>}
      {a.decisions.length > 0 && <Text as="p">Your decisions in it: {a.decisions.map((d) => `${d.id} ${d.title}`).join('; ')}.</Text>}
      {a.removed.length > 0 && <Text as="p">It removes your decisions: {a.removed.map((d) => `${d.id} ${d.title}`).join('; ')}.</Text>}
      {a.controlChanged && <Text as="p">It changes who decides what, or your always-ask list.</Text>}
      {a.state === 'stale' && (
        <Text as="p" tone="muted">
          {a.staleReason === 'rejected'
            ? `You rejected an earlier version: "${a.latest?.why ?? ''}". The developer changed it. Look again.`
            : a.changedSince.length
              ? `It changed after you approved it: ${a.changedSince.join(', ')}. Look again.`
              : 'It changed after you approved it. Look again.'}
        </Text>
      )}
      {a.summary ? (
        <Text as="p" style={{ whiteSpace: 'pre-wrap' }}>{a.summary}</Text>
      ) : (
        <Text as="p" tone="muted">The developer's agent did not write a plain summary for this change. Ask the developer before you approve.</Text>
      )}
      {a.preview && (
        <Text as="p">
          <a href={a.preview} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>Open the preview</a> to try the change.
        </Text>
      )}
      {state.done ? (
        <Text variant="small" tone="muted" role="status">
          {state.done === 'approved' ? 'You approved it. The developer can merge it now.' : 'You rejected it. Your reason goes to the developer and their agent.'}
        </Text>
      ) : (
        approve && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {rejecting && (
              <TextArea value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why you reject it, in your words" aria-label="Your reason" rows={3} />
            )}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              {!rejecting && (
                <Button size="sm" variant="primary" disabled={state.busy} onClick={() => send('approved')}>
                  {state.busy ? 'Sending…' : 'Approve'}
                </Button>
              )}
              {rejecting ? (
                <>
                  <Button size="sm" variant="primary" disabled={state.busy || !why.trim()} onClick={() => send('rejected')}>
                    {state.busy ? 'Sending…' : 'Reject'}
                  </Button>
                  <Button size="sm" disabled={state.busy} onClick={() => setRejecting(false)}>Cancel</Button>
                </>
              ) : (
                <Button size="sm" disabled={state.busy} onClick={() => setRejecting(true)}>Reject…</Button>
              )}
            </div>
          </div>
        )
      )}
      {state.error && <Text variant="small" tone="crit" role="alert">{state.error}</Text>}
    </section>
  );
}
