'use client';

import { useEffect, useState } from 'react';
import { Button, InlineCode, Panel, PanelBody, PanelHeader, Text, TextInput } from '@appmap/ui';
import { hello, pair, runLocalChecks, type Hello } from '@/lib/companion';

export type SaveChecks = (owner: string, repo: string, report: unknown) => Promise<{ saved: boolean }>;

/**
 * This machine (spec 5j): pair `map connect`, then run the local checks of the setup requirements here. The companion
 * reports present, missing or wrong version, never a value. AppMap keeps the last result with the machine and the time.
 */
export function ConnectPanel({ owner, repo, save }: { owner: string; repo: string; save?: SaveChecks }) {
  const [h, setH] = useState<(Hello & { mine: boolean }) | null | undefined>(undefined);
  const [code, setCode] = useState('');
  const [note, setNote] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState('<this address>');
  const refresh = () => hello().then(setH);
  useEffect(() => {
    setOrigin(window.location.origin);
    refresh();
  }, []);
  return (
    <Panel>
      <PanelHeader title="This machine" meta={h?.mine ? 'connected' : undefined} />
      <PanelBody>
        {h === undefined ? (
          <Text variant="small" tone="muted">Looking for map connect on this machine…</Text>
        ) : h === null ? (
          <Text as="p" variant="small" tone="muted">
            Optional. To hand prompts to your agent with one click and to check this machine from here, run <InlineCode>{`npx -y github:atralice/appmap connect --origin ${origin}`}</InlineCode> in the repo. Your browser may ask to let this page reach your local network. Without it, use Copy prompt and Check all.
          </Text>
        ) : !h.mine ? (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text variant="small" tone="muted">map connect runs{h.repo ? ` for ${h.repo}` : ''}. Type the code it shows, then confirm in its terminal.</Text>
            <TextInput value={code} onChange={(e) => setCode(e.target.value)} placeholder="6-digit code" aria-label="Pairing code" style={{ width: '120px' }} />
            <Button
              size="sm"
              variant="primary"
              disabled={busy || !/^\d{6}$/.test(code)}
              onClick={async () => {
                setBusy(true);
                setNote('Confirm in the terminal of map connect.');
                try {
                  await pair(code);
                  setNote('Connected.');
                  await refresh();
                } catch (error) {
                  setNote((error as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Connect this machine
            </Button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text variant="small" tone="muted">Connected to map connect{h.repo ? ` for ${h.repo}` : ''}. Hand to an agent shows next to the prompts.</Text>
            <Button
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setNote('Checking this machine…');
                try {
                  const report = await runLocalChecks();
                  const counts = report.results.reduce<Record<string, number>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
                  const saved = save ? await save(owner, repo, report) : { saved: false };
                  setNote(`${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(', ')}.${saved.saved ? ' Reload to see each result in Setup.' : ' Not kept: AppMap has no database here.'}`);
                } catch (error) {
                  setNote((error as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Check all on this machine
            </Button>
          </div>
        )}
        {note && <Text as="p" variant="small" tone="muted" role="status" style={{ marginTop: '8px' }}>{note}</Text>}
      </PanelBody>
    </Panel>
  );
}
