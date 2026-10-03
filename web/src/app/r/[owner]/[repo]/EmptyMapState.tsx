'use client';

import { useState } from 'react';
import { Button, Callout, CodeBlock, InlineCode, Panel, PanelBody, PanelHeader, Text, TextLink } from '@appmap/ui';
import { RepoHeader } from './RepoHeader';

/** `prompt` is core's `ONBOARD_PROMPT`, passed from the server page so core stays out of the client bundle. */
export default function EmptyMapState({ owner, repo, prompt }: { owner: string; repo: string; prompt: string }) {
  const [copied, setCopied] = useState(false);

  const copyPrompt = () => {
    navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} />

      <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
        <Panel>
          <PanelHeader title="Set up map" />
          <PanelBody>
            <Text as="p" style={{ marginBottom: '24px' }}>
              <Text as="strong">{owner}/{repo}</Text> doesn't have a <InlineCode>.map/</InlineCode> directory yet.
            </Text>

            <section style={{ marginBottom: '24px' }}>
              <Text as="h3" variant="heading" style={{ marginBottom: '4px' }}>Quick Start</Text>
              <Text as="p" tone="muted" style={{ marginBottom: '12px' }}>
                Paste this into Claude Code or another agent in the repo:
              </Text>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <CodeBlock prompt={null} style={{ flex: 1, minWidth: 0, whiteSpace: 'pre-wrap' }}>{prompt}</CodeBlock>
                <Button variant="primary" size="sm" onClick={copyPrompt} style={{ marginTop: '8px' }}>
                  {copied ? '✓ Copied' : 'Copy'}
                </Button>
              </div>
            </section>

            <Callout tone="pending" title="After the agent pushes your map:" style={{ marginBottom: '24px' }}>
              <ol style={{ margin: 0, paddingLeft: '20px' }}>
                <li>Wait a few seconds for GitHub to sync</li>
                <li>
                  <TextLink href={`/r/${owner}/${repo}`}>
                    Refresh this page
                  </TextLink>{' '}
                  to see your map
                </li>
                <li>Browse surfaces, features, and zones in the dashboard</li>
              </ol>
            </Callout>

            <Text as="p" tone="muted">
              <Text as="strong" tone="default">Note:</Text> AppMap web is read-only. All map editing happens via git commits.
            </Text>
            <Text as="p" tone="muted" style={{ marginTop: '8px' }}>
              See <TextLink href="https://github.com/atralice/appmap" target="_blank" rel="noopener">schema docs</TextLink> for more details on surfaces, features, zones, and decisions.
            </Text>
          </PanelBody>
        </Panel>
      </main>
    </div>
  );
}
