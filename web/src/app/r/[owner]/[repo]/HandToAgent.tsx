'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Text } from '@appmap/ui';
import { handoff, handoffStatus, hello, type HandoffStatus } from '@/lib/companion';

/**
 * Hand to an agent (spec 5j): with a paired `map connect` on this machine, a click puts the prompt into Claude Code.
 * The developer presses Enter there. Without the companion this shows nothing, and the page keeps its deep links and
 * Copy prompt.
 */
export function HandToAgent({ prompt, ticket, size = 'sm' }: { prompt: string; ticket?: number; size?: 'sm' | 'md' }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<{ busy?: boolean; error?: string; status?: HandoffStatus }>({});
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => {
    let live = true;
    hello().then((h) => live && setReady(!!h?.mine));
    return () => {
      live = false;
      clearInterval(timer.current);
    };
  }, []);
  if (!ready) return null;
  const s = state.status;
  return (
    <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
      <Button
        size={size}
        variant="secondary"
        disabled={state.busy}
        onClick={async () => {
          clearInterval(timer.current);
          setState({ busy: true });
          try {
            const { id } = await handoff(prompt, ticket);
            setState({ status: { status: 'opened' } });
            // The page shows the result: the branch and the pull request that the run makes. No queue: polling stops after 30 minutes.
            const started = Date.now();
            let failures = 0;
            let busy = false;
            timer.current = setInterval(async () => {
              // One call at a time; a slow or failed call does not stop the polling, five failures in a row do.
              if (busy) return;
              busy = true;
              const status = await handoffStatus(id).catch(() => null);
              busy = false;
              failures = status ? 0 : failures + 1;
              if (status) setState({ status });
              if (failures >= 5 || status?.status === 'replaced' || status?.pr || Date.now() - started > 30 * 60_000) clearInterval(timer.current);
            }, 5000);
          } catch (error) {
            setState({ error: (error as Error).message });
          }
        }}
      >
        Hand to an agent
      </Button>
      {s && (
        <Text variant="small" tone="muted" role="status">
          {s.status === 'replaced' ? 'Replaced by a newer hand-off.' : s.pr ? `Pull request #${s.pr} on ${s.branch}.` : s.branch ? `The agent works on ${s.branch}.` : 'Opened in Claude Code. Press Enter there to run it.'}
        </Text>
      )}
      {state.error && <Text variant="small" tone="crit" role="alert">{state.error}</Text>}
    </span>
  );
}
