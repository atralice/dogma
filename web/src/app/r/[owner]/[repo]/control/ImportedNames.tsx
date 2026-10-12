'use client';

import { useState } from 'react';
import { Button, Panel, PanelBody, PanelHeader, Tag, Text } from '@appmap/ui';
import type { NamesDrift } from '@/lib/env-drift';
import { PromptActions } from '../PromptActions';

export type ImportAction = (owner: string, repo: string) => Promise<{ ok: true; count: number } | { ok: false; error: string }>;

/** What the Control page knows of the names in GitHub Actions. Null: no database. */
export interface ImportedNamesView {
  importedAt: string | null;
  drift: NamesDrift;
}

const row = { display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap', paddingBlock: '4px' } as const;

/**
 * Names from GitHub Actions (spec 5e): imported as drafts marked CI, with drift both ways. The owner adds a description
 * and confirms each draft through the developer's agent. Never a value.
 */
export function ImportedNames({ owner, repo, view, importNames }: { owner: string; repo: string; view: ImportedNamesView | null; importNames?: ImportAction }) {
  const [state, setState] = useState<{ busy?: boolean; note?: string }>({});
  return (
    <Panel>
      <PanelHeader
        title="Names from GitHub Actions"
        meta={view?.importedAt ? `imported ${view.importedAt.slice(0, 16).replace('T', ' ')} UTC` : undefined}
        actions={
          view &&
          importNames && (
            <Button
              size="sm"
              variant="secondary"
              disabled={state.busy}
              onClick={async () => {
                setState({ busy: true });
                const res = await importNames(owner, repo).catch(() => ({ ok: false as const, error: 'The import failed. Try again.' }));
                setState({ note: res.ok ? `Imported ${res.count} names. Reload the page to see the drift.` : res.error });
              }}
            >
              {state.busy ? 'Importing…' : view.importedAt ? 'Import again' : 'Import names'}
            </Button>
          )
        }
      />
      <PanelBody>
        {state.note && <Text as="p" variant="small" tone="muted" role="status" style={{ marginBottom: '8px' }}>{state.note}</Text>}
        {view === null ? (
          <Text tone="muted">Importing names from GitHub Actions needs the AppMap database.</Text>
        ) : !view.importedAt ? (
          <Text tone="muted">No names imported yet. AppMap reads the names of the secrets and variables of GitHub Actions, never their values.</Text>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <section aria-label="In GitHub Actions, not in the map">
              <Text variant="label" as="p">Drafts: in GitHub Actions, not in the map · {view.drift.drafts.length}</Text>
              {view.drift.drafts.length === 0 && <Text variant="small" tone="muted">None. {view.drift.matched.length === 0 ? 'GitHub Actions has no secrets or variables in this repo.' : ''}</Text>}
              {view.drift.drafts.map((d) => (
                <div key={`${d.kind}:${d.name}`} style={row}>
                  <Text variant="data">{d.name}</Text>
                  <Tag tone="pending">CI</Tag>
                  <Text variant="small" tone="faint">{d.kind}</Text>
                </div>
              ))}
              {view.drift.drafts.length > 0 && (
                <div style={{ marginTop: '8px' }}>
                  <Text as="p" variant="small" tone="muted" style={{ marginBottom: '6px' }}>Add them to the map: your agent drafts each item, and you add the description and confirm it in the review.</Text>
                  <PromptActions repo={`${owner}/${repo}`} prompt={view.drift.addPrompt} label="Prompt to add the names" primary={false} />
                </div>
              )}
            </section>
            <section aria-label="In the map, not in GitHub Actions">
              <Text variant="label" as="p">In the map, not in GitHub Actions · {view.drift.onlyInMap.length}</Text>
              {view.drift.onlyInMap.length === 0 ? (
                <Text variant="small" tone="muted">None.</Text>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                  {view.drift.onlyInMap.map((r) => <Tag key={r.id}>{r.name}</Tag>)}
                </div>
              )}
              <Text as="p" variant="small" tone="faint" style={{ marginTop: '4px' }}>Normal for names that only a local setup or Railway uses.</Text>
            </section>
            {view.drift.matched.length > 0 && <Text variant="small" tone="muted">In both: {view.drift.matched.join(', ')}</Text>}
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}
